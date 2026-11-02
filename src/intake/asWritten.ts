/**
 * Whether the researcher said, in their own words, to build what they brought exactly as it is ("build them as written", "don't change my questions"). Then nothing is reviewed or suggested.
 * The model can say it too (`as_written` in the reply of new-activity-intake); this reads the same from the messages when it does not.
 */
export const statesAsWritten = (text: string): boolean =>
  /\b(as (they are|it is|is|written|i wrote (it|them)|they(?:'|’)re written)|exactly as (written|is|they are|i wrote (it|them))|word for word|no changes|(do not|don(?:'|’)t) (change|edit|alter|touch|rewrite|reword|improve))\b/i.test(text)
