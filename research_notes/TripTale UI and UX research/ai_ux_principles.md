# Evidence-based UX principles for AI recommendation and AI-generated-content tools (applied to TripTale)

Source access note: the network blocked pair.withgoogle.com, nngroup.com, shapeof.ai and codelabs.developers.google.com, so PAIR, NN/g and Shape of AI appear here only as search-result summaries (marked as such). The primary sources read in full were Apple's HIG (Generative AI and Machine Learning pages, fetched as .md) and the Amershi et al. CHI 2019 PDF (text extracted). Findings on academic papers come from their arXiv abstracts or the authors' own pages.

## 1. What do established guidelines say (HAX, PAIR, Apple HIG, NN/g, Shape of AI)?

### Takeaway
The major guideline sets agree on a core list:
- say what the AI can do and how well;
- explain why, in plain terms;
- make outputs easy to invoke, dismiss, correct, undo and retry;
- label AI clearly;
- set expectations about limits and hallucinations;
- make feedback voluntary, specific and acted on at once;
- adapt cautiously.

Of all these, "explain why" is the one shipped products violate most.

### Cited Findings
**Microsoft HAX (Amershi et al., CHI 2019)**
- The paper proposes 18 guidelines. They were validated in rounds, including a study in which 49 design practitioners tested them against 20 popular AI products. The paper won an Honorable Mention — [Microsoft Research](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)
- The guidelines in full, grouped by phase — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf):
  - **Initially:** G1 Make clear what the system can do; G2 Make clear how well the system can do what it can do ("how often the AI system may make mistakes").
  - **During interaction:** G3 Time services based on context; G4 Show contextually relevant information; G5 Match relevant social norms; G6 Mitigate social biases.
  - **When wrong:** G7 Support efficient invocation; G8 Support efficient dismissal; G9 Support efficient correction ("easy to edit, refine, or recover"); G10 Scope services when in doubt ("disambiguation or gracefully degrade"); G11 Make clear why the system did what it did.
  - **Over time:** G12 Remember recent interactions; G13 Learn from user behavior; G14 Update and adapt cautiously; G15 Encourage granular feedback; G16 Convey the consequences of user actions; G17 Provide global controls; G18 Notify users about changes.
- G11 ("Make clear why") had "one of the highest number of violations" and one of the fewest "does not apply" ratings. Participants could imagine explanations helping but often couldn't find any. Some explanations they did find were inadequate, e.g. "It always says the suggested route is the 'best route' but it doesn't give you the criteria for why." — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)
- The examples the paper gives of the guidelines being met:
  - Hedging language for G2 ("we think you'll like").
  - Offering 3–4 suggestions instead of auto-completing, for G10.
  - "Tap to Edit" right after the AI creates a reminder, for G9.
  - "Hiding an Ad will adjust the relevance of future ads," for G16.
  - — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)

**Google PAIR (from search summaries only; the site was blocked)**
- The guidebook has six chapters: User Needs + Defining Success, Data Collection + Evaluation, Mental Models, Explainability + Trust, Feedback + Control, Errors + Graceful Failure. The second edition adds 23 patterns organized by question, e.g. "How do I help users build and calibrate trust in my product?" — [PAIR Explainability + Trust (search summary)](https://pair.withgoogle.com/chapter/explainability-trust/)
- Its key principle: "Users shouldn't implicitly trust your AI system in all circumstances, but rather calibrate their trust." — [PAIR chapter PDF (search summary)](https://pair.withgoogle.com/chapter/People%20+%20AI%20Guidebook%20-%20Explainability%20+%20Trust.pdf)

**Apple HIG — Generative AI page (updated June 8, 2026)**
- "Keep people in control… Give them the ability to dismiss new content they don't want, and revert or retry content transformations… Clearly identify when and where you use AI." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- "Ensure a great experience even when generative features aren't available… consider offering a non-AI fallback." This applies directly to TripTale's mock mode. — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- "Set clear expectations about what your AI-powered feature can and can't do… If your feature has known limitations, let people know up front, show them how to get good results, and explain why inferior results occur." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- "Guide people… offer diverse, predefined example inputs that hint at what's possible." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)

**NN/g (from search summaries only; the site was blocked)**
- NN/g's "Explainable AI" article says explanations help users form accurate mental models and decide whether to trust an output. Well-designed disclaimers are more likely to be noticed and to help users calibrate trust. Sources should be presented in a way that prompts users to verify. Designers can't fix hallucinations themselves, because those are a technical problem. — [NN/g Explainable AI (search summary)](https://nngroup.com/articles/explainable-ai/)
- NN/g's "AI Magic 8 Ball" article warns that generative AI is probabilistic and prone to hallucination. Before relying on an output, ask whether its truth matters and whether you can verify it. — [NN/g AI Magic 8 Ball (search summary)](https://www.nngroup.com/articles/ai-magic-8-ball/)

### Inferences
- TripTale's three AI surfaces map onto the guidelines as follows:
  - **Opportunity score:** G2 and G11 (how well, and why).
  - **Hooks and captions:** G8, G9 and Apple's "Edit, Undo, Retry, Adjust".
  - **Trend labels:** G1, G2 and Apple's limitations guidance.
- Mock mode falls under Apple's "non-AI fallback" and "communicate where your app uses AI" guidance, plus HAX G18 (notify about changes). Users should always know whether outputs come from the real model or from canned or heuristic data.

### Gaps
- I couldn't read PAIR pattern texts (e.g. its specific guidance on displaying confidence), NN/g articles, or Shape of AI pattern names directly because those hosts were blocked. The IBM Design for AI guidelines were not retrieved.

## 2. Explainability and confidence: do "why" and scores increase appropriate trust or over-reliance?

### Takeaway
Explanations and confidence displays tend to increase acceptance of the AI's advice whether or not the AI is right. Simple confidence helps calibrate trust but doesn't guarantee better decisions. Explanations reduce over-reliance mainly when they're simple, the task is hard, and checking is cheap. The practical recommendation: show short, factual reasons tied to verifiable evidence (e.g. "this clip has motion + golden-hour light at 0:12–0:18") rather than bare percentages. Show numbers only if they are calibrated.

### Cited Findings
- **Bansal et al. (CHI 2021):** AI-augmented teams achieved complementary performance, but state-of-the-art explanations did not improve it beyond simply showing confidence. Explanations "increased the chance that humans would accept the AI's recommendation whether or not the AI was correct." — [arXiv 2006.14779](https://arxiv.org/abs/2006.14779); [UW IDL](https://idl.uw.edu/papers/ai-explanations-team-performance)
- **Zhang, Liao & Bellamy (FAT\* 2020, IBM):** showing confidence scores helped people calibrate trust, but calibration alone didn't improve joint decisions. Local explanations had no noticeable effect on trust calibration. — [arXiv 2001.02114](https://arxiv.org/abs/2001.02114)
- **Vasconcelos et al. (CSCW 2023; 5 studies, N=731):** over-reliance follows a cost–benefit trade-off. Simpler explanations and higher stakes reduce over-reliance. Explanations do nothing when the task is hard and the explanation complex, or when both are easy. — [arXiv 2212.06823](https://arxiv.org/abs/2212.06823); [Stanford HAI](https://hai.stanford.edu/news/ai-overreliance-problem-are-explanations-solution)
- **Buçinca, Malaya & Gajos (CSCW 2021, N=199):**
  - Cognitive forcing functions (e.g. making a decision before seeing the AI's, or a slowdown) significantly reduced over-reliance compared with simple XAI, but lowered perceived usability.
  - They helped people high in need for cognition the most.
  - The authors suggest using them adaptively, only in the cases where they matter most.
  - — [arXiv 2102.09692](https://arxiv.org/abs/2102.09692); [Harvard](https://www.eecs.harvard.edu/~kgajos/papers/2021/bucinca2021trust.shtml)
- **Apple HIG on confidence:**
  - "If you're not sure how your confidence values correlate with the quality of your results, it's not a good idea to convey confidence."
  - Translate confidence into familiar concepts. "97% match" is less actionable than "Because you listen to pop music."
  - Where a number is needed, use semantic categories ("high chance / low chance") or ranking.
  - Adapt the presentation by threshold, and don't show proactive results when confidence is low.
  - — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **Apple HIG on attribution:**
  - "Keep attributions factual… 'Because you've read nonfiction' instead of 'Because you love nonfiction'."
  - Avoid statistical jargon.
  - Avoid being too specific (which feels creepy) or too general.
  - A wrong attribution "magnifies" the original mistake.
  - — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)

### Inferences
- **Opportunity score:**
  - Show it as a band (e.g. Strong / Good / Weak) with 2–3 factual reason chips (subject, motion, light, novelty, trend fit), each linked to the evidence frame or timestamp so users can verify cheaply.
  - The literature suggests cheap verification is what turns explanations into *appropriate* rather than blind trust.
- Avoid precise "87/100" scores unless they have been validated against outcomes. If a numeric score is kept for sorting, label it as relative ("ranked within this trip") rather than predictive.
- Rank ideas by score (ordering implies confidence) rather than leaning on the number.
- A light cognitive-forcing touch, such as asking "pick your favourite clip first" before revealing the AI's pick, could reduce rubber-stamping. The evidence says it costs usability, so make it optional.

### Gaps
- I found no studies specific to creator or social-content recommendation explainability. All the evidence above comes from decision-making tasks (NLP, mazes, nutrition) and is extrapolated.

## 3. Control and editing of AI output (regenerate, variations, inline edit, history, undo)

### Takeaway
The guidelines are unanimous: put Edit / Undo / Retry / Adjust next to generated content, offer a few meaningfully different variants, confirm when a correction takes effect, and persist it. The research suggests that how much the AI writes affects quality and the user's sense of ownership in non-obvious ways, so users should control the scaffolding level.

### Cited Findings
- **Apple HIG on refinement:** "Make it easy for people to refine or revert generated results, and acknowledge when their corrections take effect… surfacing controls like Edit, Undo, Retry, or Adjust near generated content preserves people's agency." This guidance was added June 2026. — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple HIG on alternate versions:** "Consider offering alternate versions of results… multiple meaningfully different results from which people can choose… greater sense of control." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple HIG on multiple options:** prefer diverse options, avoid too many, list the most likely first (optionally preselected), make differences easy to see with brief descriptions, and learn from selections. — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **Apple HIG on corrections:**
  - Prefer guided corrections (suggested alternatives) over freeform ones where it makes sense, or combine both.
  - Show the controls the automation used so people can refine with the same controls (Photos auto-crop is the example).
  - Let people correct their corrections, and persist the result.
  - "Never rely on corrections to make up for low-quality results."
  - — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **Apple HIG on consequences:** confirm before performing irreversible actions (e.g. deleting photos, purchases) on someone's behalf. — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **HAX:** G9 (efficient correction) and G8 (efficient dismissal); the example is "Tap to Edit" shown right after the AI acts. G10: offer several suggestions when uncertain instead of committing to one. — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)
- **Dhillon et al. (CHI 2024, N=131):** scaffolding level had a U-shaped effect on writing quality and productivity. A secondary summary reports that sentence-level suggestions decreased quality, while paragraph-level suggestions improved it, especially for less experienced writers. The authors call for personalized scaffolding. — [arXiv 2402.11723](https://arxiv.org/abs/2402.11723); secondary: [UX Psychology](https://uxpsychology.substack.com/p/optimising-human-ai-collaboration)
- **2026 arXiv work on co-writing:** AI writing assistants can reduce effort and improve fluency but may weaken writers' sense of authorship. It proposes ownership-preserving patterns. — [arXiv 2601.10236](https://arxiv.org/abs/2601.10236)

### Inferences
- **Hook and caption cards:**
  - Show 3 distinct variants with differentiators labeled (e.g. "Question hook", "Bold claim", "POV").
  - Allow inline editing in place.
  - Add a "Regenerate" button plus guided tweaks ("Shorter", "More playful", "Add location").
  - Keep a version history with undo, and show a "Edited by you" marker after edits.
- **Clip and timestamp recommendations:** let users scrub to adjust in/out points, using the same timeline control the AI "used" (Apple's auto-crop analogy), and keep the AI's original suggestion restorable.
- Never auto-post, and never delete media. Confirm any irreversible step.

### Gaps
- I found no direct peer-reviewed comparison of "editable draft vs finished output" preference for social captions. The ownership evidence comes from essay co-writing.

## 4. Labeling AI content, honesty about limits, avoiding overclaiming, errors and hallucinations

### Takeaway
- Always disclose AI involvement. Labels slightly lower perceived trust or accuracy, but disclosing sources largely offsets that.
- Communicate that AI content may contain errors.
- Never present predictions such as "will go viral" or "trending" as fact without verifiable grounding.
- Scope generation away from facts the model can't verify.

### Cited Findings
- **Apple on disclosure:** "Communicate where your app uses AI… Never trick someone into thinking they're… viewing content authored by a human if they're actually interacting with AI." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple on hallucinations:** "Clearly communicate that AI-generated content may contain errors… Avoid requesting factual information unless you're confident the model has access to verified and up-to-date information." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple on limitations:** set expectations before use, demonstrate how to get the best results, explain why poor results happen (Memoji's "Low light" is the example), and tell people when a limitation is resolved. — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **Apple on blocked results:** coach people on what to try instead, and offer example requests. — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **PNAS Nexus 2024 (preregistered, N=4,976, US/UK):** labeling headlines "AI-generated" lowered perceived accuracy by about 2.66 percentage points, roughly a third of the effect of labeling them "false" (9.33pp). Participants didn't equate AI-generated with false. — [PNAS Nexus](https://academic.oup.com/pnasnexus/article/3/10/pgae403/7795946)
- **News studies:** full news articles labeled AI-generated were perceived as less trustworthy (but not less accurate). The effect "is greatly diminished when the list of sources used by the AI… is disclosed." This comes from search-result summaries of related studies. — [arXiv 2601.09620](https://arxiv.org/pdf/2601.09620); [PMC11443540](https://pmc.ncbi.nlm.nih.gov/articles/PMC11443540)
- **JMIR 2024 randomized experiment:** AI-generated-content labels had no significant main effect on perceived accuracy, credibility or sharing intention. The evidence is therefore mixed. — [JMIR Formative Research](https://formative.jmir.org/2024/1/e60024/XML)
- **HAX:** G2 "how often the AI may make mistakes" and hedging language ("we think you'll like"); G10 graceful degradation when uncertain. — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)
- **Apple on attribution:** attributions should be "factual and based on objective analysis", without implying emotions or judgments. — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)

### Inferences
- **Trend labels:**
  - "Verified" should mean "has a cited, dated source", with the source and checked-at date shown on hover or tap.
  - "Evergreen" means a format that consistently performs, not time-bound.
  - "Original" means no external trend match.
  - Avoid "viral", "guaranteed" and "trending now" unless backed by a dated source.
  - Use hedged, outcome-neutral language: "Fits a format that's performing well in travel this month (source, Dec 2026)".
- **Mock mode:**
  - Use a persistent, non-dismissable but unobtrusive badge such as "Demo data — connect an API key for real analysis" on every AI output and in the app shell.
  - Explain what differs in mock mode (e.g. "suggestions are sample templates, not based on your footage").
  - Offer a one-click path to the setting.
  - This satisfies Apple's "communicate where AI is used", "non-AI fallback" and "set expectations", and HAX G1/G2/G18.
- Use the sparkle icon or "AI" chip consistently on generated text, and switch it to "Edited" once the user changes it. That keeps the disclosure honest without stigmatizing content the user has made their own.
- Show sources for trend claims, since disclosing sources offsets the trust penalty of AI labels.

### Gaps
- I found no studies specifically on how "demo/mock mode" labeling affects trust. The guidance above is inferred from disclosure and fallback guidelines.
- I found no research on creator reactions to virality predictions.

## 5. Latency and progress UX for AI tasks (seconds to minutes)

### Takeaway
- Use classic response-time thresholds: 0.1s feels instant, 1s keeps flow, 10s is the attention limit.
- Over about 2s, show a busy indicator. Over about 5–10s, show percent-done or step progress plus a way to cancel.
- For generative jobs, use specific stage messages ("Scanning 42 clips for motion…") rather than "Processing…".
- Run long jobs in the background so people can use the rest of the app.

### Cited Findings
- **Nielsen's three limits:** 0.1s (feels direct), 1s (flow maintained, though users notice the delay), 10s (attention limit). — [NN/g video (search summary)](https://www.nngroup.com/videos/3-response-time-limits-interaction-design/); [NN/g response times](https://www.nngroup.com/alertbox/response-times.html)
- **Indicators:** a busy indicator for 2–5s delays; a percent-done indicator for longer ones. Delays over 10s should have percent-done and a way to interrupt. These come from secondary summaries of Nielsen, and the 0.1/1/10 framing is itself a synthesis of Miller (1968) and Card et al. (1983). — [Educative](https://www.educative.io/answers/what-are-response-times-in-ui); [Utrecht Univ. paper](https://dspace.library.uu.nl/bitstream/1874/431884/1/Time_swipes_when_you_re_having_fun_reducing_perceived_waiting_time_while_making_it_more_enjoyable.pdf)
- **Apple on latency:** "Factor processing time into your design… Generative models typically take longer… design a loading experience or generate in the background while a person uses another part of the app." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple on progress messages:** "Instead of 'Processing…', say 'Finding substitutions for ingredients'… Specific feedback reduces uncertainty and makes waiting feel purposeful. If something goes wrong, describe what happened in plain language and offer a clear next step." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple on stalled progress:** if progress stalls, give actionable recommendations immediately, never imply the user is at fault, and always provide a next step. This is stated for calibration flows, but the principle applies generally. — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)

### Inferences
- **Media analysis (minutes):**
  - Run it as a background job with a per-trip step tracker: Uploading → Extracting frames → Scoring moments → Drafting ideas.
  - Show counts ("18/42 clips").
  - Let users keep browsing, with a toast or notification when done.
  - Show partial results progressively, since ideas for completed clips can appear early.
- **Hook regeneration (seconds):** show an inline skeleton on the card being regenerated, stream text if possible, and keep the previous version visible until the new one arrives, so it can be restored.
- **Mock mode** should still respect realistic timing cues, or say that results are instant because they're sample data. That avoids teaching a wrong mental model.

### Gaps
- I found no peer-reviewed evidence on LLM token streaming versus waiting for a complete response, and none on skeleton screens. The search returned nothing authoritative.

## 6. Feedback loops: thumbs, dismiss reasons, learning from choices

### Takeaway
- Make feedback voluntary, lightweight and placed out of the way.
- Phrase options as consequences ("Suggest fewer food ideas"), not "dislike".
- Act on feedback immediately, persist it, and say how it changes future results.
- Combine it with implicit signals (selections, edits, exports) while guarding exploration and privacy.

### Cited Findings
- **Apple on explicit feedback:**
  - Request it only when necessary, and always make it voluntary.
  - Avoid imprecise terms like "dislike". Use consequence-phrased options ("Suggest less pop music", "Mute politics for a week").
  - Don't use icons alone.
  - Offer options that get progressively more specific.
  - "Act immediately when you receive explicit feedback and persist the resulting changes."
  - — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **Apple on generative feedback:** offer quick thumbs up/down plus optional detail, placed where it doesn't interrupt. "Establish trust by taking feedback seriously and resolving issues quickly." — [Apple HIG Generative AI](https://developer.apple.com/design/human-interface-guidelines/generative-ai)
- **Apple on implicit feedback:**
  - Use multiple signals.
  - Prioritize recent feedback.
  - Update on a cadence that matches the user's mental model; continuous re-ranking can feel rushing.
  - Don't let it shrink exploration, and beware confirmation bias.
  - Withhold sensitive suggestions.
  - — [Apple HIG Machine Learning](https://developer.apple.com/design/human-interface-guidelines/machine-learning)
- **HAX:**
  - G15 Encourage granular feedback.
  - G16 Convey the consequences of user actions (e.g. "hiding an Ad will adjust the relevance of future ads").
  - G13 Learn from behavior.
  - G14 Update and adapt cautiously; the example is a music app that refreshes only the list below a selection.
  - G17 Global controls.
  - — [Amershi et al. PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)
- **CHI 2025 interview study (34 users of Xiaohongshu/Douyin):** "Not interested" was the most-used explicit feedback (21 of 34). In a formative study, 13 of 15 participants found the options too vague to state their reasons. — [arXiv 2502.09869](https://arxiv.org/abs/2502.09869)
- **Mozilla's YouTube controls study:** measured whether "Not interested" and similar controls actually reduced unwanted recommendations, and questioned how far one negative signal should generalize. — [Mozilla Foundation](https://www.mozillafoundation.org/nl/research/library/user-controls/report/research-methodology/)

### Inferences
- **Idea cards:** use a "Dismiss" button with an optional reason sheet. The reasons should be consequence-phrased and specific to TripTale: "Not my style", "Clip quality too low", "Already posted this", "Wrong trip/location", "Don't suggest this format". Hide the card immediately, show "Got it, fewer carousel ideas for this trip · Undo", and persist the choice.
- **Hooks:** a thumbs up/down beside each variant. Treat "copied", "edited then kept", and "exported" as implicit positives.
- Don't reshuffle the whole idea list after each action (HAX G14). Refresh on an explicit "Refresh ideas" action or on the next analysis.
- Offer global controls in Settings, such as preferred formats, tone, and topics to avoid (HAX G17), with a "reset learned preferences" option.

### Gaps
- I couldn't verify the specific work by Harper or Jannach on negative feedback in recommenders. I found no quantitative evidence on how dismiss-reason sheets affect completion rates or recommendation quality.
