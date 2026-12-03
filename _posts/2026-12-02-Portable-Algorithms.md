---
layout: post
description: "Why recommendation engines shouldn't stay trapped inside streaming platforms, how LLMs let us pull the discovery layer up to the user, and what portable algorithms mean for platform moats."
title: "Portable Algorithms: Why You Should Own Your Recommendation Layer"
date: 2026-12-02 12:00:00 -0800
categories: [technology]
tags: [ai, llm, algorithms, product, streaming]
hidden: false
popular: false
---

I'm old enough to have walked the aisles of Blockbuster (and the Canadian equivalent, Rogers Video) to rent movies. Maybe it's nostalgia, but plenty of people my age (and older) remember those evenings fondly.

Picking a movie meant wandering around until a DVD cover caught your eye, or falling back on familiar sections: a favorite genre, director, or cast. We had the internet, but it wasn't normal to look up online ratings before choosing. Discovery came from word of mouth or printed newspaper reviews. I watched a lot of bad movies back then, yet I was far more forgiving of them. Without online reviews raising the bar on everything, it was easier to take a movie on its own terms.

Today, things are almost absurdly easy by comparison. I can rent or stream thousands of titles from my couch, many prepaid as part of a subscription, and my viewing habits shape what gets surfaced first: *"Because you watched Minority Report, you might like Collateral."*

Platforms don't just recommend content to me; they use my behavior to recommend content to everyone else. I rarely leave explicit ratings, yet they can infer plenty from implicit signals: how quickly I press play, whether I stop twenty minutes in or whether I finish, whether I rewatch, and whether I follow a "similar to" suggestion right afterward.

In many ways, we've never had it so good. With catalogs this large, curating a watchlist purely by hand is hard work, and rewinding twenty years to physical media wouldn't be an upgrade.

<!--more-->

### The Hidden Cost of Rented Algorithms

Still, there is something opaque about how modern discovery works. I don't know which subtle signals are being weighted, or whose goals the system is actually optimizing for.

Worse, the curation belongs to the platform, not to me. If I cancel Netflix or Prime Video, I leave my trained algorithm behind. I can't take my taste profile with me to another service, even as the same movies rotate from one platform's catalog to the next.

You can feel this misalignment in the interfaces themselves. Personally, I often spend so much time scrolling through Prime or Netflix trying to find a good movie that watching one stops feeling worth the effort. It pushes me toward multi-season TV series instead, simply to amortize the decision cost over more hours. Those interfaces rarely feel designed to maximize my experience; they feel designed to keep me inside the app.

In a sense, we're gradually trading away our agency. And as more of our lives—shopping, music, news, social feeds—become mediated the same way, algorithmic lock-in starts to carry growing leverage. If subscription prices rise, leaving feels like losing years of personalization. If an algorithm degrades, you have little choice but to accept it. If it gets nudged to favor house originals, cheaper-to-license filler, or sponsored content, those titles surface first and you rarely know why.

### Pulling the Recommendation Layer Up

We don't have to abandon algorithms to fix this. We just need to move where they live.

LLMs give us a way to pull the recommendation layer *up*—out of individual platforms and into a tool that works across all of them. Even without official integrations, frontier models are surprisingly effective as a personal discovery engine. You can start with explicit, high-precision filtering that no streaming UI exposes:

> Surface a list of thrillers currently on the services I subscribe to. Remove anything released before 1990, and prioritize the most polarizing films—lots of high and low ratings—where reviews suggest organic disagreement rather than political backlash. From that list, pick the ones with heavy dialogue and long shots.

You can also turn discovery from an exhausting evening chore into a proactive loop:

> Given the films I like and these preferences, send me a weekly list of movies available on my active subscriptions that you think I'll enjoy. I'll reply with my verdict on anything I watch—use that feedback to refine future recommendations.

Streaming platforms have one advantage in that they infer your taste rather than making you specify every rule. But natural language lets you combine inference with nuance that a thumbs-up button could never capture:

> Recommend movies across my streaming services and infer what I might like. I'm open to almost any genre or country of origin. One note on comedy: I enjoy deadpan humor built around exaggerated scenarios (*Airplane!*, *The Naked Gun*, the UK version of *The Office*), but broad comedy where actors telegraph the joke is painful for me to watch (Will Ferrell, *SNL*, *The Big Bang Theory*). Don't over-index on comedy because I mentioned it—just use that as a guardrail when you do suggest one. And don't treat it as gospel; plenty of movies I like break that rule (*Superbad*, for instance).

You don't even have to write an essay to get started. You can seed the model with an IMDb rating export, a watched list pulled from Prime, or even a photo of your old DVD shelf.

### What Changes When You Own the Layer

Pulling curation up from the streaming service to an LLM is more than a neat prompting trick. It fixes five structural limitations baked into platform-owned algorithms:

* **Finer control:** You can blend explicit constraints (decade, pacing, runtime, mood) with nuanced taste descriptions instead of trying to train a black box through accidental clicks.
* **Portability across services:** Your taste profile no longer evaporates when you cancel a subscription. You can rotate between Netflix, Prime, Criterion, and MUBI without starting from scratch.
* **Proactive discovery:** Instead of sinking thirty minutes into an interface built to maximize session time, curated picks arrive on your schedule and improve with every verdict.
* **Provider neutrality:** A personal recommender has no reason to push a platform's latest original, steer you toward cheaper licensed inventory, or keep you inside one ecosystem.
* **Recommendations outside the middle of the bell curve:** Platform algorithms naturally converge on safe, broadly appealing crowd-pleasers—titles with high completion rates and low abandonment. That keeps churn low, but it flattens discovery. An LLM working for you can deliberately pull from the tails: weird, polarizing, older, or international films that a mass-market homepage would rarely risk putting in your top row.

### Unbundling Discovery from Distribution

Zoom out, and this points to a larger second-order consequence for software and media businesses.

For the last fifteen years, consumer platforms have bundled **distribution** (the catalog, the store, the stream) with **discovery** (the algorithm deciding what you see). That discovery layer doubled as a retention moat. The longer you used a service, the better it knew you, and the harder it became to leave.

When users move the recommendation layer up to an AI that sits above the platforms, discovery starts to unbundle from distribution. If an assistant knows your taste across every catalog, individual streaming services lose a major source of lock-in. They get pushed back toward being interchangeable pipes and content libraries—competing on catalog quality, price, and playback rather than the gravity of a proprietary taste graph.

Movies are just an easy place to see this happening first. The same pressure applies anywhere a platform uses opaque personalization to keep you inside its walls: e-commerce, music, news, travel, even local dining.

### Avoiding the Next Lock-In

There is an obvious irony here. If you pull your algorithm out of Netflix only to trap it inside one AI provider's proprietary memory system, you've only moved lock-in one layer up.

To keep an algorithm truly portable, the underlying state has to stay yours. In practice, that means treating your taste like plain, exportable data: periodically exporting watch histories from platforms, keeping your own list of what you've watched, and exporting LLM conversations so you can rebuild your recommendation profile on another model—or eventually on a local model you run and control yourself.

And even though I'm excited about better algorithms, I don't want automation to replace browsing entirely. Sometimes you still want the digital equivalent of walking the aisles, just without an engagement-maximizing interface getting in the way. Alongside my LLM workflow, I built a small local utility that turns my own media library into a searchable, filterable static catalog ([here's a version with sample data](https://www.jasonwillems.com/sites/mediadatabase/output/index.html)). Owning your data gives you better recommendations, and it also lets you decide *how* you want to browse it.

As more of our choices are guided by algorithms, the real question is who they work for. Our algorithms shouldn't belong to whatever service we happen to subscribe to this month. They should belong to us, and they should follow us from platform to platform.
