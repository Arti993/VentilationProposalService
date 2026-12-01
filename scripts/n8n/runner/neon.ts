import { parseTriggerDelivery } from "@neon/functions/triggers";
import { createMonitorHandler } from "../../../src/lib/automation/trigger.ts";
import { runMonitor } from "./check.ts";
export default { fetch: createMonitorHandler(parseTriggerDelivery, () => runMonitor(process.env)) };
