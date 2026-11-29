import { isContentBlock } from "@/lib/labels";

export function questionsInOrder(survey) {
  const list = [];
  let number = 0;
  (survey?.pages || []).forEach((page, pageIndex) => {
    (page.questions || []).forEach((question, questionIndex) => {
      const content = isContentBlock(question.type);
      if (!content) number += 1;
      list.push({ question, page, pageIndex, questionIndex, number: content ? 0 : number });
    });
  });
  return list;
}
