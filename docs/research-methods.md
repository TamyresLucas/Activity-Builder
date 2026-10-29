# Research methods (previously research types)

Source: the list the researcher pasted on 2026-10-30. It replaces the earlier 14-row "Use Cases" table (`research-types.md`, now removed). The code is `src/researchTypes.ts` (`RESEARCH_TYPES`); update both together.

A research method says what kind of study is being set up. Each belongs to **one data collection mode** (live interview, AI-led interview, self-paced activity) and is offered in the intake only with that mode; a researcher who starts from a list of questions (typed or in a document) is not asked for one.

## 1. Live Interview (Human-Moderated)

Best for ambiguous problem spaces, high-stakes business decisions, and emotionally sensitive topics where an experienced researcher must interpret body language, comfort levels, and unscripted tangents in real time.

* **Semi-Structured Discovery Interviews:** Foundational exploratory research where the problem space is unknown and the conversation must pivot organically based on unexpected user revelations.
* **Moderated Usability Testing (Complex or Early-Stage):** Testing rough prototypes, multi-screen B2B workflows, or technical tools where users frequently get stuck and need subtle, non-leading facilitation to think aloud.
* **Enterprise Win-Loss & Key Account Interviews:** High-value conversations with enterprise buyers or lost prospects where building rapport and navigating complex organizational dynamics are critical.
* **Contextual Inquiries & Observational Studies:** Shadowing users in their live workplace or home environment while interjecting relevant, situational questions.
* **Sensitive / High-Emotion Studies:** Research exploring personal finances, healthcare decisions, grief, or workplace conflict that requires human empathy, ethical boundaries, and careful active listening.

## 2. AI-Led Interview (Conversational Agent)

Best when you need the qualitative depth of an interview (probing "why?") combined with the scale and speed of a survey, operating from a structured guide without human scheduling bottlenecks.

* **Concept Validation & Value Proposition Studies:** Presenting product sketches, messaging pillars, or low-fidelity concepts to dozens or hundreds of participants while using dynamic probing to uncover underlying objections.
* **Deep-Dive Churn & Exit Studies:** Going far beyond static cancellation dropdowns by asking follow-up questions about alternative tools chosen, breaking points, and pricing thresholds.
* **Feature Adoption & Pulse Feedback:** Gathering rich reactions right after a major redesign or product rollout, probing on specific friction points at a scale human moderators cannot manually handle.
* **Scoped Jobs-to-be-Done (JTBD) Discovery:** Exploratory interviews on well-defined topics (e.g., "How do you manage monthly expense reports?") where the AI follows standardized probing logic across distinct user segments.
* **High-Volume Multilingual Research:** Running uniform qualitative discovery across global markets simultaneously without hiring local moderators in every time zone.

## 3. Self-Paced Activity / Online Survey (Asynchronous & Structured)

Best for quantitative measurement, standardized task execution, sizing prevalence ("how many?"), and testing mental models without any conversational mediation.

* **Information Architecture Studies:** Card sorting (generative categorization) and tree testing (evaluating navigation hierarchies and menu labels).
* **Unmoderated Task-Based Usability Benchmarking:** Measuring quantitative performance metrics (task completion rate, time-on-task, error rate, first-click success) across a large sample.
* **Transactional Feedback Studies:** Instant, event-triggered surveys deployed directly after a key milestone (e.g., post-checkout CSAT, support ticket Customer Effort Score).
* **Relationship / Voice of Customer (VoC) Tracking:** Periodic brand and satisfaction trackers (e.g., NPS, broad product satisfaction) to identify statistical trends over quarters.
* **Preference & Trade-Off Testing:** Structured quantitative methodologies such as MaxDiff, Conjoint Analysis, and Van Westendorp pricing sensitivity tests.
* **Longitudinal Diary Check-ins:** Recurring, structured forms where participants log time-stamped events, moods, or media snippets over weeks.
