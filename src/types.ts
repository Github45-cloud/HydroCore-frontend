export type ID = string;

export interface Base {
  id: ID;
  createdAt: string;
  updatedAt: string;
  attachments?: ID[];
}

export type ProjectStatus = "Planning" | "Under construction" | "Operational" | "On hold";

export interface Project extends Base {
  name: string;
  capacityMW?: number;
  location?: string;
  river?: string;
  developer?: string;
  startDate?: string;
  codDate?: string;
  status?: ProjectStatus;
  description?: string;
}

export type Part = "hydropower" | "transmission" | "neb" | "doeb";
export type LicenseType = "PPA" | "Survey License" | "Generation License" | "Connection Agreement" | "Amendment";

export interface License extends Base {
  projectId: ID;
  part: Part;
  type: LicenseType;
  number?: string;
  authority?: string;
  applicationDate?: string;
  issueDate?: string;
  expiryDate?: string;
  status?: string;
  capacityMW?: number;
  tariff?: string;
  notes?: string;
  /** PPA: required documents already prepared (see PPA_DOCUMENTS). */
  docChecklist?: string[];
  /** Connection Agreement: substation / point where the project connects to the grid. */
  connectionPoint?: string;
  /** Amendment: which document is being amended. */
  amends?: string;
  /** Amendment: each change to the existing document and whether it is done. */
  changes?: AmendmentChange[];
}

export interface AmendmentChange {
  id: string;
  /** What is being changed, e.g. "Installed capacity" or "Clause 5.2". */
  item: string;
  /** What the existing document says now. */
  from?: string;
  /** What it should say after the amendment. */
  to?: string;
  status: "To amend" | "Amended";
  /** Date the change was approved / made. */
  amendedOn?: string;
  remarks?: string;
}

export interface ForestDoc extends Base {
  projectId: ID;
  title: string;
  docType?: string;
  refNo?: string;
  authority?: string;
  area?: string;
  treesCount?: number;
  submittedDate?: string;
  approvalDate?: string;
  expiryDate?: string;
  status?: string;
  notes?: string;
}

/** One step in a forest document's journey between offices. */
export interface ForestMovement extends Base {
  projectId: ID;
  forestDocId: ID;
  movedDate: string;
  district: string;
  office: string;
  receivedDate?: string;
  remarks?: string;
}

export type ContractorType = "civil" | "metal" | "electric";

export interface Contractor extends Base {
  projectId: ID;
  type: ContractorType;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  contractNo?: string;
  contractAmount?: number;
  agreementDate?: string;
  startDate?: string;
  startTime?: string;
  completionDate?: string;
  scope?: string;
  status?: string;
}

export type Certification = "certified" | "uncertified";

export interface Bill extends Base {
  projectId: ID;
  contractorId: ID;
  billNo: string;
  billDate: string;
  workStartDate?: string;
  workEndDate?: string;
  workDescription?: string;
  claimedAmount: number;
  certification: Certification;
  certifiedAmount?: number;
  certifiedDate?: string;
  certifiedBy?: string;
  paymentDays?: number;
  remarks?: string;
}

export interface Payment extends Base {
  projectId: ID;
  billId: ID;
  amount: number;
  dueDate: string;
  status: "scheduled" | "paid";
  paidDate?: string;
  method?: string;
  reference?: string;
  notes?: string;
}

export type TaskCategory = "civil" | "metal" | "electric" | "transmission" | "other";

export interface Task extends Base {
  projectId: ID;
  name: string;
  category: TaskCategory;
  contractorId?: ID;
  startDate: string;
  endDate: string;
  progress: number;
  notes?: string;
  /** Parent task (makes the parent a summary/group row). */
  parentId?: ID;
  /** Position among siblings. */
  order?: number;
  kind?: "task" | "milestone";
  /** Finish-to-start predecessors. */
  dependencies?: ID[];
  baselineStart?: string;
  baselineEnd?: string;
}

export interface DocumentRec extends Base {
  projectId: ID;
  category: "legal" | "design";
  title: string;
  docType?: string;
  refNo?: string;
  revision?: string;
  date?: string;
  notes?: string;
  /** User who uploaded it: always has full access and decides who else may see it. */
  createdBy?: ID;
  /** Access for every other user (default "download"). */
  everyone?: AccessLevel;
  /** Extra access for particular users, above `everyone`. */
  grants?: Record<ID, AccessLevel>;
  /** Sent by the server, never stored: what the signed-in user may do. */
  myAccess?: AccessLevel;
  canManage?: boolean;
  canEdit?: boolean;
}

export type AccessLevel = "none" | "view" | "download";

export interface FileMeta {
  id: ID;
  name: string;
  size: number;
  mime: string;
  createdAt: string;
}

/** One row of a running bill: a heading (group) or a measured work item. */
export interface BillItem {
  id: string;
  kind: "group" | "item";
  /** Item number, e.g. "G", "E1", "CW2". */
  code: string;
  description: string;
  unit?: string;
  /** Quantity and rate as per the BOQ. */
  boqQty?: number;
  rate?: number;
  /** Quantity claimed in earlier bills. */
  prevQty?: number;
  /** Quantity claimed in this bill. */
  thisQty?: number;
  /** Free-text remarks, written by hand. */
  remarks?: string;
}

/** A running (RA) bill: the "Abstract of Cost" table plus its header details. */
export interface RunningBill extends Base {
  projectId: ID;
  /** RA number: 1 for the 1st RA bill, 2 for the 2nd, ... */
  raNo: number;
  /** Display name, e.g. "2nd RA Bill". Empty means use the default from raNo. */
  name?: string;
  billDate?: string;
  contractorId?: ID;
  employer?: string;
  contractorName?: string;
  panNo?: string;
  natureOfWork?: string;
  workAmount?: number;
  /** Percent of the BOQ total added for plumbing / electrical (default 3). */
  plumbingPct?: number;
  electricalPct?: number;
  vatPct?: number;
  items: BillItem[];
}

export interface CollectionMap {
  projects: Project;
  licenses: License;
  forestDocs: ForestDoc;
  forestMovements: ForestMovement;
  contractors: Contractor;
  bills: Bill;
  runningBills: RunningBill;
  payments: Payment;
  tasks: Task;
  documents: DocumentRec;
}
export type CollectionName = keyof CollectionMap;