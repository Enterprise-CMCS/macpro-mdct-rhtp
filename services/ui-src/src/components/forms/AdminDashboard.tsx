import { JSX, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  Button,
  Heading,
  Flex,
  Accordion,
  Spinner,
  Stack,
  HStack,
  Image,
  Box,
  Text,
} from "@chakra-ui/react";
import {
  Dropdown as CmsdsDropdownField,
  Dropdown,
} from "@cmsgov/design-system";
import {
  AlertTypes,
  dropdownEmptyOption,
  Report,
  ReportType,
  RhtpSubTypeMap,
  StateDropdownOptions,
  StateNames,
  UserRoles,
} from "@rhtp/shared";
import { PageTemplate, AccordionItem, Modal, Alert } from "components";
import { ResponsiveTable, SORT_TYPE } from "components/tables/ResponsiveTable";
import {
  createReport,
  formatMonthDayYear,
  getReportByType,
  reportBasePath,
  useStore,
} from "utils";
import { MultiSelect } from "./Multiselect";
import closeTag from "assets/icons/close/icon_close_tag.svg";
import { budgetPeriodFilterOptions } from "./../../constants";
import { ReportCommentDrawer } from "components/drawers/ReportCommentDrawer";
import { getStatus } from "utils/other/status";
import { getAssignedStatesByEmail } from "utils/api/requestMethods/notificationRecipients";
import { DropdownOptions } from "types";
import { useFlags } from "launchdarkly-react-client-sdk";
import { DevTools, ToolType } from "components/devTools/DevTools";

const AdminCreateReportModal = ({
  modalDisclosure,
  reports,
  reloadReports,
}: any) => {
  const [submitting, setSubmitting] = useState(false);
  const [errorAlert, setErrorAlert] = useState();
  const [selectedState, setSelectedState] = useState(dropdownEmptyOption.value);
  const [dropdownOptions, setDropdownOptions] =
    useState<DropdownOptions[]>(StateDropdownOptions);

  const onClose = () => {
    setErrorAlert(undefined);
    setSelectedState(dropdownEmptyOption.value);
    modalDisclosure.onClose();
  };

  const onSubmit = async () => {
    setSubmitting(true);

    try {
      await createReport(ReportType.RHTP, selectedState);
      await reloadReports(ReportType.RHTP);
      onClose();
    } catch (error: any) {
      const errorMessage =
        error.message?.split(" - ").at(-1) || "Unknown error";
      setErrorAlert(errorMessage);
    }

    setSubmitting(false);
  };

  useEffect(() => {
    const statesAlreadyCreated = reports.map((report: Report) => report.state);
    const options = StateDropdownOptions.filter(
      ({ value }) => !statesAlreadyCreated.includes(value)
    );
    setDropdownOptions([dropdownEmptyOption, ...options]);
  }, [modalDisclosure.isOpen]);

  return (
    <Modal
      modalDisclosure={{
        isOpen: modalDisclosure.isOpen,
        onClose: onClose,
      }}
      content={{
        heading: "Start First Annual Report",
        subheading:
          "This will start the first annual report for the state selected below.",
        actionButtonText: "Start",
      }}
      onConfirmHandler={onSubmit}
      submitting={submitting}
    >
      {errorAlert !== undefined && (
        <Alert status={AlertTypes.ERROR} title="Failed to create report">
          {errorAlert}
        </Alert>
      )}
      <Dropdown
        label="State"
        name="State"
        onChange={(event) => setSelectedState(event.target.value)}
        options={dropdownOptions}
        value={selectedState}
      />
    </Modal>
  );
};

const budgetPeriodValues = [1, 2, 3, 4, 5];
const stateAbbr = Object.keys(StateNames);

const getSavedStateFilter = () => {
  const savedFilter = localStorage.getItem("states");
  if (!savedFilter) return [];
  return savedFilter.split(",");
};

export const AdminDashboard = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [sortedReports, setSortedReports] = useState<Report[]>([]);
  const [tableRows, setTableRows] = useState<
    (string | number | JSX.Element | undefined)[][]
  >([]);
  const navigate = useNavigate();
  const [budgetValue, setBudgetValue] = useState("All");
  const [selectedStates, setSelectedStates] = useState<string[]>(
    getSavedStateFilter()
  );
  const [selectedReportsFilter, setSelectedReportsFilter] = useState<string[]>(
    []
  );
  const [lastSorted, setLastSorted] = useState<{
    sort: string;
    type: SORT_TYPE;
  }>({ sort: "", type: SORT_TYPE.DEFAULT });

  const [commentDrawerOpen, setCommentDrawerOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report>();
  const [createReportModalOpen, setCreateReportModalOpen] = useState(false);
  const { email: userEmail, userRole } = useStore().user ?? {};
  const flags = useFlags();

  const roleSets = [
    { role: UserRoles.ADMIN, flag: flags?.adminCanEditReport },
    { role: UserRoles.PROJECT_OFFICER, flag: flags?.poCanEditReport },
  ];

  const userCanStartReport = roleSets.find(
    (set) => set.role === (userRole as UserRoles)
  )?.flag;

  const setStatesHandler = (states: string[]) => {
    const sortedStates = states.toSorted();
    localStorage.setItem("states", sortedStates.join(","));
    setSelectedStates(sortedStates);
  };

  const getReportFilterOptions = () => {
    const filteredOptions = Object.entries(RhtpSubTypeMap).filter(
      (type) => Date.now() > type[1].openDate
    );
    const keys = filteredOptions.map((option) => option[0]);
    return keys.map((key) => ({
      label: `${RhtpSubTypeMap[key]?.name} - ${RhtpSubTypeMap[key]?.dateRangeString}`,
      value: key,
    }));
  };

  const setReportsHandler = (reports: string[]) => {
    localStorage.setItem("reports", reports.join(","));
    setSelectedReportsFilter(reports);
  };

  const reloadReports = async (reportType: string) => {
    setIsLoading(true);
    const result = await getReportByType(reportType);
    //set latest edit report to the top
    setReports(
      result.toSorted((a, b) => (b.lastEdited! < a.lastEdited! ? -1 : 1))
    );
    setIsLoading(false);
  };

  const getAssignedStatesForUser = async () => {
    const sessionStateFilter = localStorage.getItem("states");
    if (!userEmail || sessionStateFilter !== null) return;
    setIsLoading(true);
    const assignedStates = await getAssignedStatesByEmail(userEmail);
    setStatesHandler(assignedStates);
    setIsLoading(false);
  };

  const getSessionReportsForUser = () => {
    const sessionReportFilter = localStorage.getItem("reports");
    if (sessionReportFilter === null || sessionReportFilter === "") return;
    setReportsHandler(sessionReportFilter.split(","));
  };

  //when the page is loaded, we load the reports and states assigned to the user
  useEffect(() => {
    //we don't have any other report types so defaulting to RHTP
    reloadReports(ReportType.RHTP);
    getAssignedStatesForUser();
    getSessionReportsForUser();
  }, []);

  useEffect(() => {
    const filterBudgetPeriod =
      budgetValue == null || budgetValue == "All"
        ? budgetPeriodValues
        : [parseInt(budgetValue)];

    const sessionStateFilter = localStorage.getItem("states");
    const filterStates = !sessionStateFilter
      ? stateAbbr
      : sessionStateFilter.split(",");

    const sessionReportFilter = localStorage.getItem("reports");
    const filteredReports = !sessionReportFilter
      ? Object.keys(RhtpSubTypeMap)
      : sessionReportFilter.split(",");

    const filtered = reports.filter(
      (report) =>
        filterBudgetPeriod.includes(report.budgetPeriod) &&
        filterStates.includes(report.state) &&
        filteredReports.includes(report.subTypeKey)
    );

    setSortedReports(filtered);
  }, [reports, selectedStates, selectedReportsFilter, budgetValue]);

  //after reports are filtered, we apply the last saved sort
  useEffect(() => {
    sortRows(lastSorted.sort, lastSorted.type);
  }, [sortedReports]);

  const handleBudgetPeriodChange = (evt: { target: { value: string } }) => {
    setBudgetValue(evt.target.value);
  };

  const clearFilter = () => {
    setStatesHandler([]);
    setSelectedReportsFilter([]);
    setBudgetValue("All");
    setSortedReports(reports);
  };

  const tagLabel = (id: string) => {
    return StateNames[id as keyof typeof StateNames] ?? id;
  };

  const removeTag = (deleteTag: string) => {
    const remainingStateTags = selectedStates.filter((tag) => tag != deleteTag);
    setStatesHandler(remainingStateTags);
    const remainingReportTags = selectedReportsFilter.filter(
      (tag) => tag != deleteTag
    );
    setReportsHandler(remainingReportTags);
  };

  const openCommentsDrawer = (report: Report) => {
    setSelectedReport(report);
    setCommentDrawerOpen(true);
  };

  const closeCommentsDrawer = (shouldReload?: boolean) => {
    setSelectedReport(undefined);
    setCommentDrawerOpen(false);
    if (shouldReload) reloadReports(ReportType.RHTP);
  };

  const buildRows = (reports: Report[]) => {
    return reports.map((report) => {
      const columnAction = (
        <HStack>
          <Button
            variant="outline"
            onClick={() => navigate(reportBasePath(report))}
          >
            View Report
          </Button>
          <Button
            variant="link"
            fontWeight="bold"
            onClick={() => openCommentsDrawer(report)}
          >
            Comment/Status
          </Button>
        </HStack>
      );

      return [
        StateNames[report.state],
        report.name,
        report.budgetPeriod,
        formatMonthDayYear(report.lastEdited!),
        getStatus(report),
        report.submissionCount,
        columnAction,
      ];
    });
  };

  const sortRows = (row: string, type: SORT_TYPE) => {
    const getValue = (answer: Report, type: string) => {
      switch (type) {
        case "State/Territory":
          return StateNames[answer.state] || "";
        case "Report Name":
          return answer.name;
        case "Budget Period":
          return answer.budgetPeriod;
        case "Last Edited":
          return answer.lastEdited!;
        case "Status":
          return getStatus(answer);
        default:
          return "";
      }
    };

    const runSort = (arr: Report[]) => {
      return type == SORT_TYPE.DEFAULT
        ? arr
        : arr.toSorted((a, b) => {
            const valueA = getValue(a, row);
            const valueB = getValue(b, row);
            if (type === SORT_TYPE.DESCENDING) {
              return valueA < valueB ? -1 : 1;
            } else {
              return valueB < valueA ? -1 : 1;
            }
          });
    };
    setLastSorted({ sort: row, type: type });
    setTableRows(buildRows(runSort(sortedReports)));
  };

  return (
    <PageTemplate type="report" sxOverride={sx.layout}>
      {userCanStartReport && (
        <DevTools
          reportType={ReportType.RHTP}
          reloadReports={reloadReports}
          reports={reports}
          type={ToolType.DASHBOARD}
        />
      )}
      <Stack sx={sx.box} gap="2rem">
        <Heading as="h1" variant="h1">
          RHTP Admin Dashboard
        </Heading>
        <Accordion
          allowToggle={true}
          defaultIndex={[-1]} // sets the accordion to closed by default
        >
          <AccordionItem label="Admin Instructions">
            {" "}
            <Box sx={sx.accordionPanel}>
              <ul>
                <li>
                  To view a state or territory's submission, select View Report.
                </li>
                <li>
                  To allow a state or territory to edit a submission, select
                  Comment/Status and change the status to Unlock.
                </li>
                <li>
                  The # column shows the submission count. This increases by 1
                  each time a state updates and resubmits a previous report.
                </li>
                <li>
                  To “Accept” a report, select Comment/Status and choose
                  “Accept” once all the report information has been reviewed and
                  verified.
                </li>
              </ul>
            </Box>
          </AccordionItem>
        </Accordion>
        {userCanStartReport && (
          <Box>
            <Text mb="spacer2">
              To begin the first annual report for a state, select Start First
              Annual Report. Note, this function will no longer be available
              after the first Annual Report.
            </Text>
            <Button
              variant="outline"
              onClick={() => setCreateReportModalOpen(true)}
            >
              Start First Annual Report
            </Button>
          </Box>
        )}
        <Heading as="h2" variant="h2">
          State Submissions
        </Heading>
        <Box>
          The table below lists RHTP reports for all states. By default, this
          list is automatically filtered to show your assigned states. Selecting
          an option from the State(s) or Budget Period dropdowns will
          immediately update the table content below. You can search and select
          multiple states to add them to your view, or select Clear Filters to
          reset the table.
        </Box>
        <Flex gap="spacer3" alignItems="flex-end" sx={sx.filters}>
          <MultiSelect
            label="Filter by State(s)"
            placeholder="Search states"
            countLabel="States"
            options={StateDropdownOptions}
            values={selectedStates}
            onChange={(selected) => setStatesHandler(selected)}
          />
          <MultiSelect
            label="Filter by Report Name"
            placeholder="Search reports"
            countLabel="Reports"
            options={getReportFilterOptions()}
            values={selectedReportsFilter}
            onChange={(selected) => setReportsHandler(selected)}
          />
          <CmsdsDropdownField
            name="budgetPeriodFilter"
            label="Filter by Budget Period"
            value={budgetValue}
            onChange={handleBudgetPeriodChange}
            options={budgetPeriodFilterOptions}
          />
          <Button
            onClick={clearFilter}
            variant="link"
            height="40px"
            fontWeight="bold"
            aria-label="Clear All Filters"
          >
            Clear Filters
          </Button>
        </Flex>
        {[...selectedStates, ...selectedReportsFilter].length > 0 && (
          <Flex gap=".75rem" flexWrap="wrap">
            {[...selectedStates, ...selectedReportsFilter].map((tag) => (
              <Button
                key={tag}
                variant="tag"
                rightIcon={<Image src={closeTag} />}
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tagLabel(tag)} tag`}
              >
                {tagLabel(tag)}
              </Button>
            ))}
          </Flex>
        )}
        {isLoading ? (
          <Flex justify="center">
            <Spinner size="md" />
          </Flex>
        ) : (
          ResponsiveTable(
            [
              { label: "State/Territory", sortable: true },
              { label: "Report Name", sortable: true },
              { label: "Budget Period", sortable: true },
              { label: "Last Edited", sortable: true },
              { label: "Status", sortable: true },
              { label: "#" },
              { label: "Actions" },
            ],
            tableRows,
            "",
            sortRows
          )
        )}
      </Stack>
      {selectedReport && (
        <ReportCommentDrawer
          modalDisclosure={{
            isOpen: commentDrawerOpen,
            onClose: closeCommentsDrawer,
          }}
          selectedReport={selectedReport}
        />
      )}
      <AdminCreateReportModal
        modalDisclosure={{
          isOpen: createReportModalOpen,
          onClose: () => setCreateReportModalOpen(false),
        }}
        reports={reports}
        reloadReports={reloadReports}
      />
    </PageTemplate>
  );
};

const sx = {
  layout: {
    ".contentFlex": {
      maxWidth: "appMax",
      marginTop: "spacer7",
      marginBottom: "100px",
      alignItems: "center",
    },
  },
  box: {
    maxWidth: "55.25rem",
  },
  filters: {
    ".ds-c-dropdown__menu-container": {
      zIndex: "1001",
    },
  },
  accordionPanel: {
    ".mobile &": {
      paddingTop: "spacer2",
    },
  },
};
