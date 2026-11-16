// Parser fixtures only, unrelated to the missing historical docs/피드백_Sample.md.
export const syntheticFeedbackCases = [
  { id:1,question:'Describe your home.',answer:'I live near work.' },
  { id:2,question:'Describe a place where you relax.',answer:'I relax in a small park.' },
  { id:3,question:'Tell me about your daily routine.',answer:'I walk before breakfast.' },
  { id:4,question:'What kind of food do you enjoy?',answer:'I enjoy simple rice dishes.' },
  { id:5,question:'Tell me about a memorable trip.',answer:'I took a short train trip.' },
] as const;
export const syntheticFeedbackMarkdown = syntheticFeedbackCases.map(item =>
  `# ${item.id}번 피드백\n\n## 문제\n“${item.question}”\n\n## 답변\n${item.answer}\n\n## 피드백\nUNIT TEST ONLY\n`).join('\n');
