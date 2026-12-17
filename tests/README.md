# # Playwright Testing

[Playwright](https://playwright.dev/) is an open source testing tool maintained by Microsoft.

## Configuration

`playwright.config.ts` may use any of [these](https://playwright.dev/docs/test-configuration) config options.

## Setup and run tests locally

To run playwright tests locally you will go to the root of the project and you'll need an updated .env with variables for the state user and admin user passwords. To accomplish this there are multiple options.

### One time setup

1. If you have a 1Password account and 1Password CLI installed locally you can run
   `./run update-env` to pull values from 1Password and create an updated .env

2. Alternatively, if you do not have a 1Password account you can copy the contents of the `.env.tpl` file to a `.env` file at the top level of the repo and reach out to the team for appropriate values to be populated by hand.

3. Install playwright tests browsers `cd tests/ && yarn playwright install`

### Run tests

There are six options for running tests locally. You can execute these commands from project root or from the `tests/` folder.

1. `yarn test:e2e`

- Starts the app locally and runs all tests in terminal. Terminates when tests complete.

2. `yarn test:e2e-deploy`

- Starts the app locally and runs only deploy-gate tests in terminal.
- Excludes tests tagged `@flaky`, `@regression`, and `@a11y`.

3. `yarn test:e2e-ui`

- Starts the app locally
- Launches Playwright UI
- Runs all the tests

4. `yarn test:e2e-deploy-ui`

- Starts the app locally
- Launches Playwright UI
- Filters to deploy-gate tests only

5. `yarn test:e2e-stable`

- Starts the app locally and runs tests in the terminal without the @flaky tag

6. `yarn test:e2e-stable-ui`

- Starts the app locally
- Launches Playwright UI
- Runs tests without the @flaky tag

### Report test data

Tests that request the `annualReport` fixture automatically reuse an unsubmitted A1 report or create one through the app dashboard if the E2E state is empty. A submitted A1 is unlocked by an admin for editing. If A1 is accepted, or reports exist but none is A1, setup fails. Seeding is limited to local and non-production deployments.

The fixture does not reset an existing report's answers. Tests that need other
report states or an empty dashboard must use their state-specific setup instead.
Reports are not deleted after tests.

Tests requesting `submittedAnnualReport` reuse a submitted A1 or complete and
submit an unsubmitted A1 through the app. The fixture releases the submitted
report after the test so it can be edited again. Submission and release change
the report's status and submission metadata and may send email. Admin unlock
requires the existing `adminCommentsEnabled` feature and creates a status comment.

For example, the shared A1 access test seeds automatically, edits the AOR name,
and verifies that an admin can see the saved value in the same report:

```sh
yarn test:e2e playwright/tests/annual-report.spec.ts --project=chromium
```

## Test Tags and Workflow Execution

Tests can be tagged with `@flaky`, `@regression`, or `@a11y` to control when they run:

- **Deploy Workflow (`deploy.yml`)**: Tests tagged with `@flaky`, `@regression`, or `@a11y` are excluded from the deployment pipeline. Only untagged tests run during deployments to ensure fast, reliable builds.

- **Regression Test Workflow (`regression-test.yml`)**: All tests run on a scheduled cron job, regardless of how they're tagged. This ensures comprehensive test coverage during regular regression testing cycles.

When writing new tests, avoid adding these tags unless the test is specifically intended to be excluded from deployment checks.

## Troubleshooting

If you run into errors after trying to run the playwright test command:

- run `yarn` in this folder
- run `nvm use` in the root directory

If you don't see any tests listed in the UI:

- open the "Filter" dropdown in the upper left of the playwright UI
- deselect all options, or ensure the selections match what you want
