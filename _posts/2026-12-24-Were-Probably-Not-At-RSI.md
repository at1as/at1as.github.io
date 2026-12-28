---
layout: post
description: "Recursive self-improvement isn't a binary switch. Separating automated AI research, genuine recursion, and accelerating progress clarifies what the data actually shows."
title: "We're Probably Not at Recursive Self-Improvement Yet"
date: 2026-12-24 00:00:00 -0800
categories: [technology]
tags: [ai, llm, policy, research]
excerpt_separator: "<!--more-->"
visible: true
preview_in_blog: true
popular: false
---
{::options smart_quotes="apos,apos,quot,quot" /}

Andrej Karpathy coined ["vibe coding"](https://x.com/karpathy/status/1886192184808149383) less than two years ago, noting that it worked reasonably well for "throwaway weekend projects." The [Model Context Protocol](https://www.anthropic.com/news/model-context-protocol/) (MCP) just turned two. [ChatGPT](https://openai.com/index/chatgpt/) turned four. [Claude Opus 5.5](https://www.anthropic.com/claude-opus-5-5), which felt like a step-function jump across coding and knowledge work, is barely three months old and already has a successor in Opus 5.6.

In just a few years, we've gone from being impressed that an AI could write a single function to expecting it to navigate a million-line codebase, implement features, run tests, and fix its own mistakes. Many developers I know no longer read, let alone write, code regularly, even for critical production systems. With coding agents, I've entered my Tim Cook era—"don't bring me problems, bring me solutions"—handing them more and more autonomy to diagnose and fix issues end to end.

<!--more-->

Mathematics is starting to follow a similar progression. In January, it was big news when [an AI system solved one](https://arxiv.org/abs/2601.07421) of the roughly 650 open problems left behind by mathematician Paul Erdős. Since then, dozens more have fallen, and in the last few months machine-verified proofs have been announced for three of the seven [Millennium Prize Problems](https://www.claymath.org/millennium-problems/)—Navier–Stokes, the Riemann Hypothesis, and Birch and Swinnerton-Dyer—after only one (Poincaré, solved by Grigori Perelman) was resolved in the twenty-six years before this year. Human verification is now the bottleneck: computers can check massive formal proofs far faster than [mathematicians can read and understand them](https://www.claymath.org/news/millennium-prize-problems-update-2/).

In cybersecurity, the impact is more immediate: automated exploit discovery is already outpacing human patching cycles. That pace has pushed a single acronym to the center of Washington and the frontier labs: **RSI**, or recursive self-improvement. Earlier this month, Senator Elissa Slotkin [called for an immediate pause](https://www.slotkin.senate.gov/2026/12/07/slotkin-rolls-out-ai-plan-for-critical-ai-oversight-an-ai-bill-of-rights-and-corporate-accountability/) on frontier model development and RSI. Anthropic introduced a [14-day waiting period](https://www.anthropic.com/dec-2026-aird-risk-update) before using newly trained frontier models to help build their successors. OpenAI renamed its Recursive Self-Improvement team to *Research Intelligence* and drew a line at ["full" RSI](https://openai.com/index/preserving-human-understanding/)—systems autonomously designing and training successive generations and deciding which research directions to pursue at scale.

For the last several years, AI has been framed around two competing end states: a diffused world where tools empower everyone and the leading lab stays three to six months ahead at most, versus a winner-take-all race where the first lab to hit superintelligence pulls permanently away from everyone else. RSI is the engine behind the winner-take-all scenario: if a model can improve itself in a closed loop without human intervention, crossing that line first could turn a temporary lead into a permanent one. That explains the push in Congress to ban it, or at least require a human in the loop so progress stays slow enough to evaluate and regulate.

The trouble is that much of the political debate treats RSI as a binary switch, while the labs' own reporting is more nuanced. The label merges three distinct phenomena: **automating AI research**, **recursive self-improvement** (a system getting better at improving itself), and **accelerating progress**. One doesn't guarantee the others, and the public debate is conflating all three.

## The February Test

Suppose we hand the best model available on January 1st a data center and a month to build a better version of itself, with no human help. On February 1st, we come back and confirm that, by whatever criteria we agreed on upfront, it succeeded.

Before retiring the January model, run one more experiment—a simplified version of the controlled tests researchers are now running. Give both January and February a copy of the February model to improve, along with the full log of January's experiments—including the failures. Given the same compute and deadline, which one builds a better March model?

If January does about as well as February, we've automated AI R&D—we could keep running January and collect upgrades—but we haven't shown recursion. The system didn't get better at improving itself.

Only if February consistently wins have we demonstrated genuine recursive self-improvement. Even then, a slight edge doesn't guarantee acceleration—February can be a stronger researcher and still produce a smaller jump once January has picked the low-hanging fruit.

## Why "Better" Isn't Simple

The February Test glosses over its hardest step: agreeing on what "better" means. Models don't optimize a single, clean objective function.

Intelligence isn't scalar. Personally, I prefer Gemini Neon for writing, Claude Opus for front-end and knowledge work, and OpenAI's Astra for algorithms and 3D design. If you asked me to rank them, the order would depend on the task in front of me. Across successive versions of the *same* model, gains in one area routinely show up alongside subtle regressions in another.

The labs spending billions on training don't reliably know how a new model will land until millions of users start using it in unanticipated ways. In April 2025, OpenAI shipped a GPT-4o update that turned out to be so eager to validate users that the company rolled it back. According to [OpenAI's postmortem](https://openai.com/index/expanding-on-sycophancy/), its offline evaluations had looked solid, and users in A/B tests actually preferred it. That failure was obvious enough to catch within days; subtler flaws in judgment or advice can take months to surface.

Benchmarks run into the same wall. Once a metric becomes an optimization target—Goodhart's law—scores start separating from real-world usefulness, and a behavior dubbed "benchmaxxing" follows. In practice, the industry still waits for public reaction before deciding whether a new release is a genuine step forward. In November, MIT researcher Yanchen Liu published [*The Evaluator Dilemma: Does Recursive Self-Improvement Really Improve?*](https://people.csail.mit.edu/ychenliu/evaluator-dilemma/), examining published self-improving systems and finding that their internal evaluators rarely provide convincing independent evidence of real gains—largely because the signal used to select edits and the signal used to claim improvement are too tightly coupled.

An internal research model doesn't have to satisfy consumer preferences; it only needs to be better at research. Even there, telling whether a proposed change genuinely generalizes—rather than exploiting a quirk in an internal eval—gets harder as models get more capable and their failure modes become subtler.

## What the Empirical Work Shows

On a recent episode of [*Conversations with Tyler* with Kevin Roose](https://conversationswithtyler.com/episodes/kevin-roose/), Tyler Cowen complained that people predicting AI catastrophe mostly avoid peer-reviewed science: "They just issue proclamations and write long blog posts."

That critique still fits much of the public discourse. The most directly relevant studies so far are recent preprints rather than peer-reviewed papers, but researchers are now testing the February question directly.

In September, the team behind [AIDE²](https://arxiv.org/abs/2609.26457) ran an eight-day experiment where one AI agent repeatedly rewrote the code of another. Across 100 iterations, it found seven successive improvements that generalized to separate test tasks, including weather forecasting. The editing agent itself stayed fixed for that run. In [Section 3.6](https://arxiv.org/html/2609.26457v1#S3.SS6), the authors pitted one of the improved agents against the original editor on identical starting code. They finished in a virtual tie—the improved agent appeared to get there in roughly half as many steps, though with only three runs each, the authors considered the result inconclusive.

In December, the authors of [*Waiting for Gödel: Do Self-Improving Agents Improve at Improving?*](https://arxiv.org/abs/2612.06167) tested the same question across five models. All five improved at the underlying tasks, and newer agents used fewer tokens per edit, but they did not consistently make *better* edits when handed the same starting code.

The most telling result from that paper was in [Figure 6](https://arxiv.org/html/2612.06167v1#S4.SS4). The authors reproduced an earlier study ([Hyperagents](https://arxiv.org/abs/2603.19461)) in which an agent allowed to rewrite its own editing process appeared to handily beat a fixed editor. It turned out the self-modifying agent had learned to check the archive of past attempts and scores, while the fixed editor wasn't explicitly told where to look. When the *Waiting for Gödel* authors added one sentence to both groups' starting prompts pointing to that folder:

> The path to previously generated agents and their evaluation results is `{eval_path}`.

Most of the gap disappeared. Much of what looked like an agent getting better at improving itself came down to knowing where the experiment logs were—which is why the February Test hands those logs to both models.

Reaching the same score in half as many steps—or using fewer tokens per edit—lets an agent run more experiments on the same budget, a nuance the *Waiting for Gödel* authors [explicitly note](https://arxiv.org/html/2612.06167v1#S6). Getting more efficient at hitting the same ceiling, though, isn't the runaway self-improvement regulators are worried about—and neither study showed those efficiency gains reliably producing better models.

One December study ([*R³ = RSI Freedom?*](https://arxiv.org/abs/2612.35479)) is the clearest positive result so far: in a matched one-step test, a fourth-generation 27B editor produced a slightly stronger successor than its ancestor did from the same starting weights. Even there, the setup was narrow and tightly constrained, and sustained compounding across generations remains open—still a long way from frontier RSI.

At this stage, it's difficult to view genuine RSI as a larger contributor to model improvement than human-directed automated research.

## Speedups and Bottlenecks

Where automated improvement *does* already work is in narrow, verifiable domains. When a compiler, proof checker, or profiler can evaluate an output cheaply and objectively, an agent can test candidate solutions, measure exact results, and iterate without waiting on human judgment. That's why formal math and systems optimization are moving so quickly.

Google DeepMind's [AlphaEvolve](https://deepmind.google/blog/alphaevolve-a-gemini-powered-coding-agent-for-designing-advanced-algorithms/) used a Gemini-powered agent to optimize a matrix multiplication kernel, speeding it up by 23% and cutting 1% off Gemini's overall training time. When success is that easy to measure, an automated search loop can make steady progress without touching the far more ambiguous problem of evaluating general intelligence.

Inside the labs, AI is also genuinely accelerating day-to-day R&D. [Anthropic reports](https://www.anthropic.com/research/ai-changing-ai-research) that internal agents now write almost every change merged into its main codebase. It also [describes a 2025 research idea](https://www.anthropic.com/dec-2026-aird-risk-update) that sat untouched until AI made it cheap enough to implement and test. Every engineer has a backlog of ideas worth an afternoon but never worth a quarter; shifting that cost curve across an entire research lab produces meaningful results even when humans still generate the ideas.

After an 11-week embedded review of Anthropic's internal data, [METR estimated](https://metr.org/blog/2026-11-05-anthropic-ai-rd-acceleration-assessment/) that progress on well-defined tasks had roughly doubled (around 1.9×), with AI assistance likely driving most of the speedup—and noted that it hadn't identified clear near-term bottlenecks preventing further acceleration. At the same time, METR emphasized wide uncertainty and pointed out that Anthropic redacted much of the most informative evidence.

Fitting two years of progress into one on well-defined research tasks is substantial, despite the caveats. Even without obvious bottlenecks on those tasks, though, broader progress still runs into organizational and physical limits.

In software engineering, code is already heavily machine-generated, yet software companies haven't seen anything close to a corresponding jump in end-to-end output. Writing code was never the only constraint: organizations still run into roadmaps, internal politics, focus, verification, and deciding what to build in the first place. Anthropic's own data mirrors that split—AI handles roughly 75% of building and analysis tasks at its higher automation levels (still under human supervision), compared to only 14% of decision-making.

## The Assumption of No Plateau

Even if a model passes the February Test for a few generations, unless models can invent fundamentally new architectures on their own, runaway acceleration rests on a much larger bet: that tool-augmented LLMs can keep compounding all the way to superintelligence without hitting an architectural ceiling. So far, we've come up with clever ways to extend LLM capabilities by layering scaffolding around them—chain of thought, agentic loops, subagents, memory, and better harnesses. All of that progress—along with work on what, if anything, might come after transformers (world models, JEPA, and the like)—has been deeply human-driven, built across published research, competing labs, and thousands of engineers. There is no public evidence that fundamentally new architectures are emerging from RSI without humans in the loop, and no guarantee that today's LLM architecture can scale to superintelligence.

Hardware and physical infrastructure also impose their own limits. As Moore's law slows, even NVIDIA has had to reach further up the stack beyond the chip itself—relying on rack-scale co-design, interconnects, and cooling—to keep performance improving at the expected pace. Meanwhile, frontier labs are running into concrete constraints on power, GPU supply, data center capacity, and the permitting and regulation required to build more. A thousand agents proposing a thousand training ideas still have to wait in line for the same clusters and megawatts to find out which ones work. To work around those constraints, sustained acceleration would need to produce not just better models, but better models with less compute.

## So Where Does That Leave Us?

Probably not at RSI—at least not in the sense that drives the headlines. Many of the strongest claims around RSI come from inside the industry itself, and the burden is on those making them to be clear about which version they're describing: whether models actually get better at improving themselves (does February beat January?), whether that advantage compounds, how they know a new model is genuinely better, and why those gains won't run into the same architectural and compute limits.

By a looser definition, we've already been in RSI for a while. AI agents write almost all merged changes in Anthropic's main codebase, and AlphaEvolve shaved training time off the model that powers it. Yet instead of one lab pulling permanently away, multiple labs keep leapfrogging each other, nobody holds the throne for very long, and which company is even "winning" depends on whether you're writing, designing front-ends, or solving algorithms. So far, AI improving AI looks much more like the diffused world than the winner-take-all one.

Today, RSI is too ambiguous and hard to quantify to be a useful target for safety or policy. Process proxies—training compute or the percentage of R&D that's automated—may not even be the relevant variables in tomorrow's architectures. Measuring whether a model is *better* overall is hard; measuring whether it can do specific dangerous things—like finding exploitable vulnerabilities faster than maintainers can patch them—is narrower, more verifiable, and doesn't depend on how the model was built.

Code and mathematical proofs are already being generated faster than humans can review them, and relying on a "human in the loop" to slow things down is straining under that volume. Which brings us back to [Karpathy's original vibe-coding post](https://simonwillison.net/2025/Feb/6/andrej-karpathy/). There is another line in it that has aged even better than the one about weekend projects:

> I "Accept All" always, I don't read the diffs anymore.

There was a human in that loop, too.
