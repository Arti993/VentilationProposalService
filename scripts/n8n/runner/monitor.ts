import { runMonitor } from "./check.ts";
try {console.log("Automation monitor:",await runMonitor(process.env));}
catch {console.error("Automation monitor failed; check database and Telegram connectivity. No delivery acknowledgement was recorded.");process.exitCode=1;}
