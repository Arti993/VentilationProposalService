/** Present historical technical diagnostics without exposing internal service details. */
export function positionReason(reason:string|undefined):string {
 if(!reason)return "";
 if(/^LLM недоступен/i.test(reason))return "Автоматическое сопоставление временно недоступно. Проверьте позицию вручную.";
 if(/\[постпроверка:/i.test(reason))return "Соответствие не подтверждено. Проверьте параметры и выберите позицию прайса.";
 return reason;
}
