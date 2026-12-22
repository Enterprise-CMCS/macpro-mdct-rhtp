import { request } from "@playwright/test";
import {
  CognitoIdentityClient,
  GetCredentialsForIdentityCommand,
  GetIdCommand,
} from "@aws-sdk/client-cognito-identity";
import { isUserRole, UserRoles } from "@rhtp/shared";
import { readFile } from "node:fs/promises";
import * as aws4 from "aws4";
import { stateAbbreviation, stateUserAuthPath } from "./consts";

type AwsCredentials = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
};

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

type SavedAuthState = {
  origins: {
    origin: string;
    localStorage: { name: string; value: string }[];
  }[];
};

const TOKEN_EXPIRATION_BUFFER_SECONDS = 60;

async function getJwtRequestConfig() {
  const context = await request.newContext();
  try {
    const baseUrl = process.env.BASE_URL || "http://localhost:3000";
    const response = await context.get(new URL("/env-config.js", baseUrl).href);
    if (!response.ok()) {
      throw new Error(
        `Could not load JWT test configuration: HTTP ${response.status()}`
      );
    }
    const contents = await response.text();

    function readConfig(key: string): string {
      const value = contents.match(
        new RegExp(`^\\s*${key}:\\s*"([^"]+)"\\s*,?\\s*$`, "m")
      )?.[1];
      if (!value) {
        throw new Error(`JWT test configuration is missing ${key}`);
      }
      return value;
    }

    return {
      appOrigin: new URL(response.url()).origin,
      apiUrl: readConfig("API_URL"),
      region: readConfig("API_REGION"),
      cognitoRegion: readConfig("COGNITO_REGION"),
      userPoolId: readConfig("COGNITO_USER_POOL_ID"),
      userPoolClientId: readConfig("COGNITO_USER_POOL_CLIENT_ID"),
      identityPoolId: readConfig("COGNITO_IDENTITY_POOL_ID"),
    };
  } finally {
    await context.dispose();
  }
}

function isLocalStack(apiUrl: string): boolean {
  const hostname = new URL(apiUrl).hostname;
  return (
    hostname === "localstack" ||
    hostname === "localhost.localstack.cloud" ||
    hostname.endsWith(".localhost.localstack.cloud")
  );
}

async function getStateUserRequestData() {
  const config = await getJwtRequestConfig();
  const token = await getSavedStateUserToken(config);
  if (isLocalStack(config.apiUrl)) {
    return { config, token, credentials: undefined };
  }

  const credentials = await getCognitoCredentials(config, token);
  return { config, token, credentials };
}

async function getCognitoCredentials(
  config: { identityPoolId: string; cognitoRegion: string; userPoolId: string },
  token: string
): Promise<AwsCredentials> {
  const client = new CognitoIdentityClient({
    region: config.identityPoolId.split(":")[0],
  });
  const logins = {
    [`cognito-idp.${config.cognitoRegion}.amazonaws.com/${config.userPoolId}`]:
      token,
  };
  try {
    const { IdentityId } = await client.send(
      new GetIdCommand({
        IdentityPoolId: config.identityPoolId,
        Logins: logins,
      })
    );
    if (!IdentityId) {
      throw new Error("Cognito did not return an identity ID");
    }
    const { Credentials } = await client.send(
      new GetCredentialsForIdentityCommand({ IdentityId, Logins: logins })
    );
    if (
      !Credentials?.AccessKeyId ||
      !Credentials.SecretKey ||
      !Credentials.SessionToken
    ) {
      throw new Error("Cognito did not return complete AWS credentials");
    }
    return {
      accessKeyId: Credentials.AccessKeyId,
      secretAccessKey: Credentials.SecretKey,
      sessionToken: Credentials.SessionToken,
    };
  } finally {
    client.destroy();
  }
}

async function getSavedStateUserToken(config: {
  appOrigin: string;
  userPoolClientId: string;
}): Promise<string> {
  const state: SavedAuthState = JSON.parse(
    await readFile(stateUserAuthPath, "utf8")
  );
  const entries = state.origins.find(
    (item) => item.origin === config.appOrigin
  )?.localStorage;
  const prefix = `CognitoIdentityServiceProvider.${config.userPoolClientId}`;
  const username = entries?.find(
    (item) => item.name === `${prefix}.LastAuthUser`
  )?.value;
  const savedToken = entries?.find(
    (item) => item.name === `${prefix}.${username}.idToken`
  )?.value;

  if (!username || !savedToken) {
    throw new Error(
      "No state-user ID token found in saved auth state; run Playwright setup again"
    );
  }
  const payload = getTokenPayload(savedToken);

  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    throw new TypeError("The state-user ID token is missing its expiration");
  }
  if (payload.exp <= Date.now() / 1000 + TOKEN_EXPIRATION_BUFFER_SECONDS) {
    throw new Error(
      "The state-user ID token is expired or nearly expired; run Playwright setup again"
    );
  }

  const roles = payload["custom:cms_roles"];
  if (
    typeof roles !== "string" ||
    roles.split(",").find(isUserRole) !== UserRoles.STATE_USER
  ) {
    throw new Error("The test user must have the state-user role");
  }
  if (payload["custom:cms_state"] !== stateAbbreviation) {
    throw new Error("The test user's state does not match TEST_STATE");
  }
  return savedToken;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getTokenPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("The state-user ID token has an invalid format");
  }
  const payload: unknown = JSON.parse(
    Buffer.from(parts[1], "base64url").toString("utf8")
  );
  if (!isRecord(payload)) {
    throw new Error("The state-user ID token has an invalid payload");
  }
  return payload;
}

export async function getStateUserToken(): Promise<string> {
  const config = await getJwtRequestConfig();
  return getSavedStateUserToken(config);
}

export function buildForgedJwt(token: string): string {
  const parts = token.split(".");
  const payload = getTokenPayload(token);
  const roles = payload["custom:cms_roles"];
  if (
    typeof roles !== "string" ||
    roles.split(",").find(isUserRole) !== UserRoles.STATE_USER
  ) {
    throw new Error("The test user must have the state-user role");
  }
  payload["custom:cms_roles"] = UserRoles.ADMIN;
  parts[1] = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return parts.join(".");
}

async function executeSignedRequest(
  method: HttpMethod,
  config: { apiUrl: string; region: string },
  path: string,
  token: string,
  credentials?: AwsCredentials,
  body?: unknown
) {
  const url = new URL(`${config.apiUrl.replace(/\/+$/, "")}${path}`);
  const headers: Record<string, string> = { "x-api-key": token };
  let bodyString: string | undefined;
  if (body !== undefined) {
    if (method !== "POST" && method !== "PUT") {
      throw new Error(`${method} requests cannot have a JSON body`);
    }
    bodyString = JSON.stringify(body);
    if (bodyString === undefined) {
      throw new Error("The API request body could not be serialized as JSON");
    }
    headers["Content-Type"] = "application/json";
  }

  if (!isLocalStack(config.apiUrl)) {
    if (!credentials) {
      throw new Error("AWS credentials are required to sign the API request");
    }
    const signed = aws4.sign(
      {
        service: "execute-api",
        region: config.region,
        method,
        host: url.host,
        path: url.pathname + url.search,
        headers,
        body: bodyString,
      },
      credentials
    );
    for (const [name, value] of Object.entries(signed.headers ?? {})) {
      if (value !== undefined) {
        headers[name] = Array.isArray(value) ? value.join(", ") : String(value);
      }
    }
  }

  const context = await request.newContext();
  try {
    const response = await context.fetch(url.toString(), {
      method,
      headers,
      data: bodyString,
    });
    return { status: response.status() };
  } finally {
    await context.dispose();
  }
}

export async function authenticatedRawRequest(
  method: HttpMethod,
  path: string,
  body?: unknown
) {
  const { config, token, credentials } = await getStateUserRequestData();
  return executeSignedRequest(method, config, path, token, credentials, body);
}

export async function requestWithCustomToken(
  method: HttpMethod,
  path: string,
  token: string,
  body?: unknown
) {
  const { config, credentials } = await getStateUserRequestData();
  return executeSignedRequest(method, config, path, token, credentials, body);
}
