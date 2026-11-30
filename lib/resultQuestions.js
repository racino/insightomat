import { questionLabel } from "@/lib/logicText";
import { questionsInOrder } from "@/lib/questionOrder";
import { resultOperators } from "@/lib/resultFilter";

export function resultQuestionChoices(survey) {
  return questionsInOrder(survey)
    .filter((entry) => resultOperators(entry.question.type).length)
    .map((entry) => ({
      id: entry.question.id,
      type: entry.question.type,
      label: questionLabel(entry, survey),
      options: (entry.question.options || [])
        .filter((option) => option?.id)
        .map((option) => ({ id: String(option.id), label: String(option.label || option.id) })),
    }));
}
