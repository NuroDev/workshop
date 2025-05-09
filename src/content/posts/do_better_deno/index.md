---
title: Do better Deno
description: Let's discuss the current state & future of Deno & how I think they can improve.
icon: 'CircleFadingArrowUp'
publishedAt: 2025-05-02
draft: true
archived: true
---

I recently came across [this article](https://dbushell.com/2025/04/28/denos-decline/) from David Bushell on his experience using Deno & why he thinks "Deno is done".

Reading through it, I found myself agreeing with a number of the points he made. But also that some of the points feel overlooked or that I don't agree with. As such I thought I would share my thoughts on the matter & how I feel about the current state of Deno & how I think they could do better.

## Deno Deploy

Currently I only really use Deno Deploy for basic scripts or mini-sites I want to host so I am by no means currently using it in a major capacity & so I never really noticed these issues until I read through his post.

After reading through David's post & looking through Deno's documentation, yes. It seems like it is true that Deno Deploy has had a **major** scaling back of their global reach when it comes to their deployment network. Going from 35 regions down to just 6 seems dismally small. Compared to other legitimate providers offering anywhere from 50-100+ locations globally.

Which is even more disappointing when you realize, according to this modal inside the dashboard, subscribing to their paid tier doesn't even increase this available location count. If I am paying you money for a "global" platform, the least you can do is actually offer me global coverage. Or at minimum, a few more regions than the default six.

![A screenshot of a modal in the Deno Deploy dashboard showing the feature differences between their "Free" and "Pro" plans.](pro_plan.png)

Along with this, latency has been a key issue [being discussed](https://github.com/denoland/deploy_feedback/issues/505) since September 2023 & still not resolved or improved to the point it's no longer a key issue with the platform. In fact [that whole repository](https://github.com/denoland/deploy_feedback/issues), to me, shows just how abandoned Deno Deploy feels lately. 400+ issues open at the time of writing and having a skim through them many seem to have little to no replies from the Deno team. Mostly community members asking "Any update on this?". 

Now, I did see that a member of the Deno team did actually reply to David's original post [on HackerNews](https://news.ycombinator.com/item?id=39137549), primarily replying to the issues about Deno Deploy.

> the recent reduction in regions is part of an ongoing effort to drive down the cost of the platform for customers.

> Also, we can do better at proactively communicating these changes and releasing doc updates at the same time as rolling out the changes.

As I kind of expected, the reason for the scaling back of regions is to cut costs. I am fine if they need to do this, but you MUST communicate it to your users, especially those who are paying for the service. Time will only tell if they do actually improve on this kind of communication in future.

My main hope is that their "nextgen" version of Deno Deploy (I am keeping an eye on repos like [this one](https://github.com/denoland/nextgen-install)) will fix a lot of these issues, but only time will tell if that is the case.

## Deno Fresh

What new startup business focused around web development isn't complete without its own framework? Deno is no different with their own framework called [Fresh](https://fresh.deno.dev/). This I was actually super interested in and thought was going to be something special when they brought on [Marvin Hagemeister](https://github.com/marvinhagemeister), one of the creators of [Preact](https://preactjs.com/), to help develop the framework.

However, as David rightly points out, the framework has been in a state of limbo for a while now. The last major release was version `1.7.3` released in October 2024 & Deno has done little to no work on either marketing the framework or developing it further.

Now, this one I am happy to overlook a bit more as it's not a core necessity of the Deno ecosystem. I guess we will just have to wait and see if/whenever the magical day comes that version 2 gets released. If it's still being worked on at all that is.

## Deno KV

Now, this one I only slightly agree with David on. Deno KV was released back in 2023 & since then for the most part it hasn't really changed. Except for a few minor additions like queues. But to me that is mostly fine. However...

I wouldn't mind that as much if Deno KV was stable. Wait, is it stable? I can't tell. It's been behind the `--unstable-kv` flag since its announcement in 2023 but Deno Deploy supports it and seems like one of the core features & selling points of Deno lately. Which if that is the case, why is it not stable yet? Especially after being available for so long.

Either stabilize or keep tinkering with it to make it better while it's still being marked as unstable.

## SQLite

Following from the above, and to another one of David's points, a database is a core component of any product & offering one natively is a no-brainer.

So why did it take the Node.js team adding `node:sqlite` for Deno to realize "Oh, yeah. We should probably add that as well".

Don't get me wrong, I know Bun mainly kicked off this feature with their `bun:sqlite` support. But I am surprised Node.js caught up before Deno did.

## JSR

This is where I start to get into some of the points I disagree with David on.

He equates [JSR](https://jsr.io/) to the ["We have food at home"](https://knowyourmeme.com/memes/we-have-food-at-home) meme as if JSR is some cheap knockoff of npm. I don't see it that way. To me JSR has the foundation to be a great package manager, and not just for Deno but for the whole web ecosystem. Native TypeScript support, ESM only so no more CommonJS shit, docs generation, runtime specific labeling, and 1-1 interop with npm just to name a few key features.

And as a cherry on top, `yarn` & `pnpm` just added support for installing packages with a `jsr:` prefix. So adoption is rising.

Also, fuck npm. 5 years since being acquired by GitHub and they have done little to no work on the platform. A TypeScript badge? A new "Code" tab that has been in "Beta" for what feels like forever? You still cannot create organization level access tokens! At this point just double publish to GitHub's own package registry and slowly deprecate npm.

I am genuinely bullish on JSR. Is it perfect? No. But do I think it will slowly eat away at npm's market share? **Absolutely!** Just as long as Deno makes sure to keep maintaining it and adding features to do the same and better than npm.

My one note for the Deno team here: Don't you ever **EVER** remove the old HTTP ESM import system. For a variety of reasons it's still insanely handy to be able to just give users a link to some raw code to import & use, Go style.

## OpenTelemetry

> The Deno 2.2 headline feature was… wait for it… 🎉 telemetry!
>
> Yeah, Deno is done.

Built in observability is a bad thing? Don't get me wrong, is it the feature I was expecting or excited for? No. But it's not exactly a bad thing either.

Monitoring and observability is a HUGE part of any kind of production use case, and so as Deno continues slowly working its way into being used in production by more and more people, it only seems like a good thing that this is offered, no?

Now, Deno just needs to get it stable so `--unstable-otel` isn't needed & it will be another solid feature to entice developers to make the switch to Deno.

## Node.js compatibility

Now, I will happily admit that I am not the biggest fan of Deno adding full backwards compatibility with Node.js.

However, I get it. I understand why they are doing it. For me personally when trying out something new I am happy to try out a new way to do things. `Deno.env` over `process.env`, etc. But if you're wanting to get more people to switch from Node.js to Deno, then you need to make it as easy as possible for them to do so. This means adding the backwards compatibility.

The only reason I am not a fan of it is because I still try to see Deno as a green field project that is trying to do things differently, and so bringing on all the old APIs feels like you're just clinging to the past. But if you're able to offer a 1-1 drop in replacement for Node.js that instantly gives you more performance & features, then I can understand the priority for the Deno team.

Ideally in the future I think it would be better runtime specific imports, like `node:fs`, `node:path`, etc, are all deprecated and removed & so instead the expected standard is a single top-level global like `Deno` or `Bun` & package imports for any standardized utils, like `@std/path`, `@std/dotenv`, etc. This way runtime specific code is isolated to a single top-level global & anything else imported is runtime agnostic.

## Conclusion

I like Deno. I really do and I want it to succeed since Node.js has been asleep at the wheel for so long. But I think they're losing their way a bit and falling off the path from what originally made them so appealing. When Deno first started I always saw them as the ones that said "Fuck whatever exists now, let's redo it and do it right this time!". But as of late, which I can kind of understand to some extent, seems to be more about play catch up & adding backwards compatibility to get more users in to use Deno.

I just hope that they don't lose their eye on the ball of what made Deno great & fixing all of the shit from the early days of web dev. No more CommonJS. No more Gulp or Grunt. Good web standards with sane defaults & a runtime to use it all.
