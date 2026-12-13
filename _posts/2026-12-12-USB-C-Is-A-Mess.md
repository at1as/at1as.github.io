---
layout: post
description: "Standardizing on one oval connector didn't eliminate cable complexity—it just hid it behind identical plugs, and locked a physical bottleneck into law."
title: "USB-C Is a Mess"
date: 2026-12-12 00:00:00 -0800
categories: [technology]
tags: [tech, hardware, design, regulation, standards]
visible: true
preview_in_blog: true
popular: false
image:
  path: /assets/images/posts/2026-12-12-USB-C-Is-A-Mess/og-card.png
  alt: "One USB-C port branching into three identical-looking cables with different capabilities: power only, 480 Mbps USB 2, and 80 Gbps Thunderbolt."
  width: 1200
  height: 630
---

A friend recently remarked that the single best piece of tech legislation to come out of the EU was forcing electronics onto a common USB-C standard. Even Elon Musk—rarely a fan of European regulators—gave the EU credit for it, and I’ve heard the same sentiment echoed by dozens of others.

<!--more-->

<div class="tweet-embed">
<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Have to give the EU regulators credit where it’s due for making all Apple products use USB-C</p>&mdash; Elon Musk (@elonmusk) <a href="https://x.com/elonmusk/status/2112348601255125059?ref_src=twsrc%5Etfw">October 20, 2026</a></blockquote>
</div>

It’s easy to understand why. I’m sure I’m not the only one with a Noah’s Ark of cables stuffed in a bin: proprietary chargers for old cellphones, laptops, digital cameras, printers, and handheld consoles. I kept them sorted and labeled for as long as I could, before it simply became unmanageable. Many of those orphaned cords can no longer be matched to a device, yet I still can’t bring myself to throw them away—knowing I’ll *never* be able to replace them once they’re gone.

I don’t long for the days of carrying both VGA and HDMI adapters only to encounter a projector with a DVI cable. Worse than the three competing video standards was the rotating cast of data and charging cables: Mini-USB, Micro-USB, USB 3.0 Micro-B for portable drives, FireWire, Thunderbolt, Lightning, USB-A, and eventually USB-C.

<div class="tweet-embed">
<blockquote class="twitter-tweet"><p lang="en" dir="ltr">I’m calling for a total and complete ban on all USB-A, USB-B, mini-USB and micro-USB cables from entering my apartment until we can figure out what the hell is going on</p>&mdash; Jason Willems (@jasonwillems) <a href="https://x.com/jasonwillems/status/1709038018185875716?ref_src=twsrc%5Etfw">October 3, 2023</a></blockquote> <script async src="https://platform.x.com/widgets.js" charset="utf-8"></script>
</div>

USB-C gave smaller manufacturers a widely supported connector that consumers actually liked. The EU’s Common Charger Directive turned that momentum into law. Because global supply chains rarely maintain regional hardware variants, the standard cascaded worldwide—much like GDPR did for privacy.

Apple adopted USB-C early on MacBooks and the iPad Pro, then begrudgingly brought it across iPhones, AirPods, and external keyboards ahead of the EU deadline. Doing so meant giving up Lightning, a proprietary port Apple monetized through licensing and used to keep accessory-invested customers tied to its ecosystem. Today, for the first time, you can realistically run your entire life on two cables—USB-C and HDMI (plus perhaps an Ethernet or fiber line from the wall to your router).

By almost every measure, this looks like an unqualified success.

And yet, unpopular as it sounds, I think USB-C is a *mess*.

### Visible Friction Became Invisible Failure

That tangled history didn’t happen by accident. Early cables lacked integrated circuits, so each connector had to be physically wired for one electrical job. Meanwhile, devices kept shrinking beyond the bounds of the ports that plugged into them, competing ecosystems used proprietary plugs for lock-in, and new technologies occasionally demanded a clean break—like the shift from analog VGA to digital HDMI.

Annoying as those mismatched connectors were, they had one underrated virtue: each plug told you what it was for. You couldn’t mistake a power brick for a monitor cable or an Ethernet cord for a phone charger. When you grabbed the wrong cable, the failure was obvious—it simply didn’t fit.

USB-C, however, didn’t eliminate the underlying complexity of moving power, high-speed data, and video across competing protocols and wattages. It just tucked all of it behind a single familiar oval shell. Inside the devices—and sometimes the cables—microcontrollers now silently negotiate what each connection is supposed to do. Plug your AirPods into your laptop, and the laptop sends power. Plug the laptop into a monitor, and it delivers video.

When that negotiation works, it feels effortless. When it doesn’t, nothing looks wrong. You haven’t eliminated the Noah’s Ark of cables—you’ve just made every animal on the ark look identical.

It’s the physical equivalent of a problem I explored in [Future-Proof Naming]({% post_url 2026-07-09-The-Naming-Ceiling %}) and the follow-up case study [What’s Bigger Than Max?](/sites/model-names/#usb): when one familiar label hides incompatible capabilities underneath, the complexity doesn’t disappear—it just gets pushed onto the user to debug. "USB-C" describes only the shape of the plug, not what the cable or port can actually do.

<style>
  .post-content .usb-article-figure {
    margin: 36px 0;
    padding: 20px 18px 14px;
    background: #f9faf8;
    border: 1px solid #e2e6df;
    border-radius: 10px;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #25312c;
    container-type: inline-size;
  }

  .post-content .usb-families {
    display: grid;
    grid-template-columns: 3fr 2fr;
    column-gap: 10px;
  }

  .post-content .usb-family {
    display: grid;
    grid-row: span 2;
    grid-template-rows: subgrid;
    border-top: 2px solid #768a7e;
    background: #e9ede6;
    padding: 12px 0;
  }

  .post-content .usb-family-ended {
    border-color: #a16b41;
    background: #f3e9de;
  }

  .post-content .usb-family h4 {
    align-self: center;
    margin: 0 5px 10px;
    text-align: center;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
    color: #42574a;
  }

  .post-content .usb-family-ended h4 {
    color: #704725;
  }

  .post-content .usb-plugs {
    display: flex;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .post-content .usb-plugs li {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-rows: 40px auto;
    align-items: start;
    justify-items: center;
    gap: 5px;
    margin: 0;
    padding: 0 2px;
    text-align: center;
    font-size: 13px;
    font-weight: 700;
    line-height: 1.3;
  }

  .post-content .usb-plugs img {
    align-self: center;
    height: auto;
    max-width: 88%;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }

  .post-content .usb-plugs small {
    display: block;
    color: #5b665f;
    font-size: 11px;
    font-weight: 400;
    margin-top: 2px;
  }

  .post-content .usb-flow {
    display: block;
    width: 100%;
    height: 46px;
    color: #78887c;
  }

  .post-content .usb-cables {
    max-width: 620px;
    margin: 0 auto;
    text-align: center;
  }

  .post-content .usb-port {
    position: relative;
  }

  .post-content .usb-port h4 {
    position: absolute;
    left: 64%;
    top: 11%;
    transform: translateY(-50%);
    margin: 0;
    font-size: clamp(12px, 2cqi, 15px);
    font-weight: 600;
    line-height: 1.15;
    color: #25312c;
  }

  .post-content .usb-cables img {
    display: block;
    width: 100%;
    height: auto;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }

  .post-content .usb-branches {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    row-gap: 4px;
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
  }

  .post-content .usb-branches li {
    display: grid;
    grid-row: span 3;
    grid-template-rows: subgrid;
    align-items: start;
    border-top: 1px solid #d5dbd3;
    margin: 0 6px;
    padding: 8px 2px 2px;
  }

  .post-content .usb-branches h5 {
    margin: 0;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
    color: #25312c;
  }

  .post-content .usb-branches strong {
    font-family: 'Georgia', serif;
    font-size: clamp(16px, 3cqi, 22px);
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.02em;
    color: #1f2937;
  }

  .post-content .usb-branches small {
    font-size: 11.5px;
    line-height: 1.4;
    color: #5b665f;
  }

  .post-content .usb-article-figure figcaption {
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px solid #e2e6df;
    font-size: 0.85rem;
    line-height: 1.5;
    color: #5b665f;
    text-align: center;
  }

  @container (max-width: 540px) {
    .post-content .usb-families {
      column-gap: 6px;
    }
    .post-content .usb-family h4 {
      font-size: 11.5px;
    }
    .post-content .usb-plugs li {
      grid-template-rows: 32px auto;
      font-size: 11px;
    }
    .post-content .usb-plugs small {
      font-size: 10px;
    }
    .post-content .usb-branches li {
      margin: 0 2px;
    }
    .post-content .usb-branches h5 {
      font-size: 11px;
    }
  }
</style>

<figure class="usb-article-figure" aria-label="Five older USB connector shapes converge on the USB-C port used in newer devices. Three identical-looking cables fit this port and have very different capabilities.">
  <div class="usb-families">
    <div class="usb-family">
      <h4>Legacy connectors still specified</h4>
      <ul class="usb-plugs">
        <li><img src="/sites/model-names/images/usb-standard-a.png" width="72" height="27" loading="lazy" alt="Rectangular USB-A plug"><span>USB-A<small>Computer ports</small></span></li>
        <li><img src="/sites/model-names/images/usb-standard-b.png" width="50" height="43" loading="lazy" alt="Square Standard-B plug"><span>Standard-B<small>Printers</small></span></li>
        <li><img src="/sites/model-names/images/usb-micro-b.png" width="40" height="13" loading="lazy" alt="Shallow Micro-B plug"><span>USB 2 Micro-B<small>Older phones</small></span></li>
      </ul>
    </div>
    <div class="usb-family usb-family-ended">
      <h4>New certification ended in 2021</h4>
      <ul class="usb-plugs">
        <li><img src="/sites/model-names/images/usb-mini-b.png" width="40" height="18" loading="lazy" alt="Narrow Mini-B plug"><span>Mini-B<small>Older cameras</small></span></li>
        <li><img src="/sites/model-names/images/usb-micro-b-3.png" width="73" height="14" loading="lazy" alt="Wide two-section USB 3 Micro-B plug"><span>USB 3 Micro-B<small>Portable drives</small></span></li>
      </ul>
    </div>
  </div>
  <svg class="usb-flow" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" stroke-width="1.5">
      <path vector-effect="non-scaling-stroke" d="M100 0 C100 28 500 12 500 45"/>
      <path vector-effect="non-scaling-stroke" d="M300 0 C300 20 500 18 500 45"/>
      <path vector-effect="non-scaling-stroke" d="M500 0 V53"/>
      <path vector-effect="non-scaling-stroke" d="M700 0 C700 20 500 18 500 45"/>
      <path vector-effect="non-scaling-stroke" d="M900 0 C900 28 500 12 500 45"/>
    </g>
    <path fill="currentColor" d="M492 49h16l-8 11z"/>
  </svg>
  <div class="usb-cables">
    <div class="usb-port">
      <img src="/sites/model-names/images/usb-c-cables.svg" width="600" height="181" loading="lazy" alt="Three separate cables with identical USB-C ends pointing toward the same oval socket.">
      <h4>USB-C port</h4>
    </div>
    <ul class="usb-branches">
      <li><h5>Plugable Charge-Only</h5><strong>Power only</strong><small>No file transfer or video</small></li>
      <li><h5>Apple USB-C Charge Cable</h5><strong>480 Mbps</strong><small>USB 2 maximum · no video</small></li>
      <li><h5>Apple Thunderbolt 5 Pro</h5><strong>80 Gbps</strong><small>USB4 maximum · DisplayPort 2.1</small></li>
    </ul>
  </div>
  <figcaption>Five older plug shapes converged into one port—and immediately branched back out into incompatible cables. From <a href="/sites/model-names/#usb">What’s Bigger Than Max?</a></figcaption>
</figure>

### Same Plug, Different Cables

Pick up any stray USB-C cable off a desk and there is no obvious way to tell what it can actually do.

Some cables—including plenty of cheap cords bundled with accessories and dedicated charge-only leads—carry power and nothing else. Apple’s own braided USB-C Charge Cable handles high wattage, but tops out at 480 Mbps USB 2.0 data and carries no video signal at all. Most charging cables aren’t high-speed data cables; most data cables aren’t Thunderbolt cables. And even within standard USB-C data cords, you’re juggling different USB speed tiers and power ratings (60 W versus 240 W).

You might assume the simple fix is to buy the highest-spec Thunderbolt cable for everything. In practice, one cable isn’t a clean superset of another. Passive high-bandwidth cables have to be short, thick, stiff, and expensive to preserve signal integrity; active cables can carry quirks when falling back to older USB modes; long flexible charging cords intentionally leave out high-speed data lanes. On my own desk right now, I have one computer that requires my Insignia USB-C cable to connect to my external monitor, and another where only the monitor’s own Thunderbolt cable will work. Figuring that out wasn’t a matter of reading a spec sheet—it meant trial and error, ordering replacement cables online and hoping the next one would finally wake the screen.

Compounding the problem, most cables aren’t clearly labeled. There is now a niche market for dedicated hardware cable testers—little circuit boards you plug a USB-C cord into just to learn what specs it supports. Worse yet, I ordered one: after a move jumbled my neatly sorted cables together, there was no easy way left to tell them apart. The USB Implementers Forum has rolled out newer printed markings to show speed and wattage on the plug itself, which helps, though squinting at microscopic icons on a connector starts to feel uncomfortably close to my college years decoding color bands on a resistor.

I’ve worked through most of this pain (with plenty of help from ChatGPT along the way). If you’re reading this, though, there’s a reasonable chance you’re the acting IT support for family or friends. You already know how painful a living room TV setup can be—juggling remotes, inputs, and soundbars even when the cords look different. Now swap all those distinct cables for identical-looking ones and ask whether that simplifies the troubleshooting:

> "Why won’t my monitor turn on with this cable?"  
> "That’s a charging cable."  
> "But it’s the right connector."  
> "Yes—it fits, it just doesn’t carry video."

{% include usb-c-workbench.html %}

### Same Plug, Different Ports—and Bricks

Even if you magically standardize every cable in your house, the ports themselves tell the same white lie.

For a while I dismissed this as a Windows problem, comforted by the assumption that on a Mac, every USB-C port could do everything. Then Apple released the MacBook Neo: both ports look identical and both charge the laptop, yet only one can drive an external monitor and neither supports Thunderbolt. The same silent split shows up on phones. Plug an iPhone 16 and an iPhone 16 Pro into the same laptop with the same cable, and the Pro transfers files roughly twenty times faster (10 Gbps USB 3 versus 480 Mbps USB 2); the iPhone 16e drops external display support altogether without changing the port name.

On my 2024 Asus G14, both USB-C ports support DisplayPort, yet only one can charge the laptop—and even that port accepts far less wattage than its dedicated power brick. Run the machine hard over USB-C and it either throttles performance or leans on the battery to absorb power spikes, quietly wearing it down. I discovered that far too late, when I was shocked to check my battery health and find its maximum capacity down to 60%.

Port asymmetry got bad enough on PCs that Microsoft stepped in. In 2025, the company revealed that 27% of PCs with USB4 had hit a limited-functionality notification when someone plugged in a device—prompting updated [Windows 11 certification rules](https://techcommunity.microsoft.com/blog/microsoftusbblog/ending-usb-c%C2%AE-port-confusion/4410479) requiring charging, data, and external display support across every USB-C port. That should gradually reduce confusion, though it also closes off an easy way for budget manufacturers to trim costs on secondary ports.

I’d have loved a “limited functionality” notification on a recent flight. I’d bought USB-C headphones because neither my Dell XPS nor my iPhone has a headphone jack. The seatback TV had a USB-C port, so I plugged them in.

<img src="/assets/images/posts/2026-12-12-USB-C-Is-A-Mess/seatback-usb-c-headphones.jpg" width="1152" height="1536" loading="lazy" alt="My USB-C headphones plugged into the bottom of the seatback TV, beside a USB-A port and two round headphone sockets." style="display: block; width: 100%; max-width: 360px; height: auto; margin: 1.5rem auto;">

Did that port even support audio? The best I could do was sit there thinking, *“Well, I haven’t heard anything for 30 seconds. I guess it doesn’t work.”*

Even within each underlying standard—USB Power Delivery, Thunderbolt, DisplayPort, and USB data—there are multiple versions that the port, the cable, and the software all have to mutually support. When a connection underperforms or fails, nothing tells you which of those three links is the limiting factor. Layer on the rest of the ecosystem and the "one cable" promise frays further:

* **Power bricks are just as opaque:** I recently outfitted my house with 70 W, 100 W, and 140 W Anker chargers. They all look like variations of the same minimal rectangle, yet grabbing the wrong one silently changes how fast—or whether—your laptop charges under load.
* **High power still outruns the spec:** Gaming laptops with discrete GPUs regularly exceed USB-C’s 240 W Extended Power Range ceiling. Raising that cap isn’t simple: pushing more current requires thicker, stiffer cables, while raising voltage demands more complex power-supply electronics and stricter safety margins.
* **Negotiation isn’t infallible:** Every so often, plugging two USB-C devices together causes the wrong one to start charging the other.
* **Physics gave way to software for security:** When power and data share the same plug, connecting to an unfamiliar charging port means trusting software safeguards—rather than an absence of data pins—to keep the connection power-only.

### The Cost of Freezing a Plug in Law

Some of these headaches are fixable. Better cable markings and symmetric laptop ports will gradually sand down the worst confusion. What’s much harder to fix is the physical geometry you lock in when you write a connector into law.

For a stretch, smartphone miniaturization slowed down because buyers wanted bigger batteries and larger camera sensors more than another shaved millimeter. It was easy to assume port thickness had stopped being a constraint.

That assumption is already breaking. Foldable phones have reopened the race for thinness, because every millimeter saved on each half counts twice when the phone is shut. Ultra-thin book-style foldables from Chinese manufacturers—devices like the Oppo Find N5 and Honor Magic V5, sitting right around 4.1 to 4.2 millimeters unfolded—are now essentially as thick as the USB-C port housing itself. Engineers have hit a literal physical floor set by the plug.

Even Apple’s retired Lightning connector was meaningfully smaller and thinner than USB-C. Yet under the EU’s Common Charger Directive, selling a wired phone, tablet, or laptop with a smaller charging port isn’t just discouraged in Europe—it’s against the law. Manufacturers are left choosing between living with that thickness floor, dropping wired ports altogether, or bypassing the European market.

### A Better Candidate for the EU’s Best Tech Policy

So was USB-C really the EU’s greatest piece of tech legislation? I’m not arguing the old world was better—it was bad, just in a different, more visible way. Would I trade what we have now to go back to a bin full of proprietary bricks and VGA adapters? Probably not. But did we get the simple, universal future we were promised? Definitely not.

Still, my bet is no. Mandating a single physical plug cleared out a lot of junk drawers, but for me it traded immediate convenience for a slower, more frustrating headache years later—one I only really noticed once I had to untangle why identical cables and ports kept behaving differently. In the process, it also froze a physical bottleneck into hardware design.

If you want a much stronger candidate for the EU’s best tech policy, look instead at the **right to data portability**—the principle that users should be able to export their own data out of the platforms where they generated it.

As I wrote in [Portable Algorithms]({% post_url 2026-12-02-Portable-Algorithms %}) (and saw firsthand after [giving an AI years of my personal archive]({% post_url 2026-11-24-I-Gave-ChatGPT-Everything %})), we’re moving into an LLM-powered world where your history, taste, and context are becoming the most valuable layer of your digital life—and the next major lock-in moat. Being able to pull your own data out of a service and carry it with you across tools, models, and platforms gives users real agency.

The payoff from standardizing a plug was immediate and easy to photograph. The payoff from portable data is quieter, slower, and likely to matter far more over the next decade.
