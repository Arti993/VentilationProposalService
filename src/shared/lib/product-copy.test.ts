import {describe,it,expect} from "vitest";
import {positionReason} from "./position-reason";
import {requestErrorMessage} from "./errors";
describe("customer-facing diagnostic text",()=>{
 it("hides provider errors in historical result reasons",()=>{const result=positionReason("LLM недоступен, требуется ручная проверка (Error: provider-secret)");expect(result).toContain("Проверьте позицию вручную");expect(result).not.toContain("provider-secret");expect(result).not.toContain("LLM");});
 it("replaces historical internal validation details",()=>{const result=positionReason("Объяснение [постпроверка: несуществующий priceId=internal]");expect(result).toContain("Соответствие не подтверждено");expect(result).not.toContain("priceId");});
 it("preserves equipment details and useful warnings",()=>{for(const text of ["Угол не указан в смете, принят 90°","Позиция не найдена в прайсе: тройник 315/200"]){expect(positionReason(text)).toBe(text);}expect(positionReason(undefined)).toBe("");});
 it("hides technical transport and server errors",()=>{for(const error of [new TypeError("network"),new Error("Internal Server Error"),new Error("invalid input syntax for numeric"),new Error("POLZA_API_KEY missing")])expect(requestErrorMessage(error,"Повторите попытку.")).toBe("Повторите попытку.");});
 it("preserves actionable validation messages",()=>{expect(requestErrorMessage(new Error("Файл больше 5 МБ."),"Ошибка")).toBe("Файл больше 5 МБ.");});
});
