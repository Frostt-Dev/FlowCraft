import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

const workflowSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: "Untitled Workflow", trim: true },
    userId: { type: String, index: true },
    nodes: { type: [Schema.Types.Mixed], default: [] },
    edges: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

const credentialSchema = new Schema(
  {
    workFlowId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, index: true },
    credentials: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);

const executionStepSchema = new Schema(
  {
    nodeId: { type: String, required: true },
    nodeType: { type: String, required: true },
    status: {
      type: String,
      enum: ["processing", "completed", "error"],
      required: true,
    },
    output: { type: Schema.Types.Mixed },
    error: { type: String },
    startedAt: { type: Date },
    finishedAt: { type: Date },
  },
  { _id: false }
);

const executionSchema = new Schema(
  {
    executionId: { type: String, required: true, unique: true, index: true },
    workflowId: { type: String, required: true, index: true },
    triggerType: {
      type: String,
      enum: ["manual", "webhook", "schedule"],
      default: "manual",
    },
    status: {
      type: String,
      enum: ["running", "completed", "failed"],
      default: "running",
    },
    triggerPayload: { type: Schema.Types.Mixed },
    steps: { type: [executionStepSchema], default: [] },
    startedAt: { type: Date, default: () => new Date() },
    finishedAt: { type: Date },
  },
  { timestamps: true }
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export type WorkflowDoc = InferSchemaType<typeof workflowSchema>;
export type CredentialDoc = InferSchemaType<typeof credentialSchema>;
export type ExecutionDoc = InferSchemaType<typeof executionSchema>;

export const UserModel: Model<UserDoc> =
  (mongoose.models.Users as Model<UserDoc> | undefined) ??
  mongoose.model<UserDoc>("Users", userSchema);

export const WorkflowModel: Model<WorkflowDoc> =
  (mongoose.models.WorkFlows as Model<WorkflowDoc> | undefined) ??
  mongoose.model<WorkflowDoc>("WorkFlows", workflowSchema);

export const CredentialModel: Model<CredentialDoc> =
  (mongoose.models.Credentials as Model<CredentialDoc> | undefined) ??
  mongoose.model<CredentialDoc>("Credentials", credentialSchema);

export const ExecutionModel: Model<ExecutionDoc> =
  (mongoose.models.Executions as Model<ExecutionDoc> | undefined) ??
  mongoose.model<ExecutionDoc>("Executions", executionSchema);
