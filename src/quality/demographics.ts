/**
 * Standard demographic and screening questions (age, gender, income, education, work, household, where someone lives, language …). Every study asks them the same way and they are always in
 * scope: they do not have to serve a learning objective or relate to the research goal, so they are never called out of scope.
 */
const DEMOGRAPHIC =
  /\b(?:how old|your age|age (?:group|range|bracket)|which (?:age|gender)|your (?:gender|sex)|gender identity|what is your gender|annual (?:household )?income|household income|income (?:range|bracket|level)|(?:highest )?(?:level of )?education|employment (?:status|type)|occupation|your (?:job|profession|industry)|marital status|relationship status|household size|how many (?:people|adults|children|kids) (?:live|are) in your (?:household|home)|children (?:under|in your)|ethnic(?:ity)?|race\b|zip ?code|postal ?code|(?:which|what) (?:country|state|province|region|city) (?:do you|are you)|where (?:do you|are you) (?:live|located|based)|country of residence|primary language|language (?:do you|you) speak|native language)\b/i

export const isDemographic = (text: string) => DEMOGRAPHIC.test(text)
