# Changelog

This file records user-facing Simply Ambient releases. Version 2.0.0 is compared with the previous finished Android production build, 1.0.5.

## Unreleased

- The sleep timer, routine steps, and fade-outs keep running on Android while the phone is locked. They used to wait until the app was opened again.
- A pause from the lock screen stops every layer while the phone stays locked.
- The screen stays on during a breath practice.
- Words typed in Gratitude, Intentions, Release, or a message to us stay put when you leave the page. They are held in memory only until you save them.
- Start Session sits directly under the frequency, on screen without scrolling.
- A Thought to Carry stays at the top of Tones on every phone size.
- Opening a tab for the first time no longer stalls. The other tabs are prepared quietly after launch, and nothing is requested for Stars until you open it.
- Fans, noises, bowls, and the other generated sounds start right away on phones. They are now carried in the app as lossless loops, which adds about 16 MB. Before, the phone made them on the spot and froze while it did.
- Sliders are smoother, both for tones and for soundscape volume.
- Traditional pitches, chakras, and doshas say which octave you are hearing, such as "Plays near 264 Hz, one octave below 528".
- Schumann is labeled 8 Hz, the beat it plays, with a note that Earth's figure is 7.83 Hz.
- Begin on the Chakras tab plays the center highlighted there.
- The volume check appears before the first sound of any kind, including soundscapes, saved mixes, and imported audio.
- Seven new soundscapes: Rain on a Tent, Underwater, Green Noise, Singing Bowls, Wind Chimes, Cat Purr, and Tumble Dryer. That makes 24, all offline, and the new ones add nothing to the download because the app makes them as they play. The library gains a BOWLS & CHIMES section, and FANS & VENTS becomes AROUND THE HOUSE.
- The soundscape scenes are redrawn and sit clear of the text and controls. Waves roll, the Hearth has flames, stars stay in the sky, the airplane has real windows, and the train passes hills, towns, and poles.
- Scenes gather speed when a sound starts and settle when it stops. They used to jump back to their first frame. Fans spin up and wind down, and a new fan speed takes over in place.
- The scenes follow the Reduce Motion setting.
- The breathing visual keeps turning for the whole practice on the web version. It used to stop after about thirty seconds.
- Small text is larger on every screen: labels start at 10 points and descriptions at 11. Capricorn and Brown Noise trade a dark brown for a lighter one that is easy to read.
- Before anything plays, the app rests in a deep indigo, and Start Session and Begin already wear the color of the tone they will play.
- Each room in More has its own clear icon, shared by its tile and its page. Ceiling Fan, Desk Fan, and Vent Hum have new icons too.
- Background rings appear only while sound plays and are fainter behind text. The affirmation and grounding cards keep their words clear of them.
- The soundscape player comes first on its page.
- Titles no longer lose the tail of a "y", long path names have room, numerals in serif type sit level, and the practice calendar is spaced properly.
- Tab changes, opening a room, small messages, and the breathing visual switch are slower and softer. The daily quote fades on Android.

## 2.1.0 · December 2026

- A calmer look throughout: every panel is now clear glass that lets the page's color through, in place of the navy cards. Small labels are brighter so they stay readable when a playing tone lights the page.
- The Session Chamber shows ripple rings behind the beat: three circles that move outward while a tone plays, slower for delta and quicker for gamma.
- Tarot cards open with a plain reading of what the card means, upright or reversed, for all 78 cards. The traditional description of the card's imagery is still there, folded under "Imagery and tradition".
- Drawing a new tarot card now deals a different card each time. The card source had begun returning the same cards for repeated requests.
- Saved mixes lead the Quick Starts row, so a mix you save is the first thing you see.
- Soundscape scenes are redrawn to sit clear of the player controls, with a true crescent moon on night scenes.
- Deleting a mood or gratitude entry removes its mark from the practice calendar, and the gratitude streak, daily affirmation, horoscope, and mood charts all turn over with the day while the app stays open.
- A pause from the lock screen, a headset, or another app now stops every layer, including imported audio. A soundscape volume change made during a crossfade is kept.
- Breath phases are announced once each to screen readers.
- Fixed a page that could shift sideways, a white sliver under the mini player, and several smaller layout slips.
- Four new soundscapes: Box Fan, Ceiling Fan, Desk Fan, and Vent Hum, grouped under FANS & VENTS. The three fans take a Low, Medium, or High speed from the player card; the setting is remembered and a fan that is already turning changes speed in place. Each has its own animated scene: spinning rotors, an oscillating desk fan, and breathing vent slats.
- Saving a preset while a soundscape plays now offers to save it as a mix. The mix keeps the soundscape, its volume, the tone volume, and the fan speed, and applying it brings the soundscape lane back.
- Lock screen and media notification controls on Android and iOS show the current band and beat, or the soundscape, and a pause from the lock screen or a headphone button is reflected in the app.
- The Profile page keeps a practice calendar: days with five minutes or more of listening, a finished breath session, a mood check-in, or a gratitude entry, plus the current streak and days logged. Mood and gratitude days from earlier versions appear too.
- Long-press the app icon for Deep Sleep, Morning Focus, Box Breathing, or Soundscapes. The app also answers `simplyambient://` links such as `simplyambient://routine/deep-sleep` and `simplyambient://breathe/box`, so the iOS Shortcuts app and Android automations can start a session.
- The sleep timer eases audio out on the web build the way it already did on native.
- Soft Rain, Trickling Stream, and Forest Air ship as seamless three-minute loops instead of the full-length recordings, taking bundled audio from about 60 MB to 18 MB with no change in level.
- Under the hood, every procedural soundscape now comes from one shared generator on native and web, so the two platforms produce the same sound.

## 2.0.1 · July 2026

- Soundscapes now starts pinned in the navbar, so it is one tap away on a fresh install. Tap the pin on its page to remove it; the choice sticks across launches.
- Onboarding steps now settle in smoothly with no flash between pages, and the continue button always clears the Android gesture bar on tall pages.
- Cooler, longer sessions on Android: the full-screen backdrop and veil hold still during playback while each room keeps its own playback animation, glass headers use a static tint, and the room medallion ring rests instead of breathing forever. This removes the sustained GPU load that warmed the phone during listening and while browsing.
- The full two-ear ripple field plays again during sound on Android, all three rings per side at the band's tempo. The rings are cheap native strokes; only the mid-screen glow and corner ripples stay retired there as the remaining thermal trim.
- Fixed background scrolling under the new React Native architecture: drags that started on open background were claimed by the ambient layer and never reached the page, so scrolling only worked from cards. Every page now scrolls from anywhere.
- Soundscape tiles stay responsive: synthesized soundscapes render in slices instead of freezing the app for seconds on first play, repeat taps share one preparation, and rendered audio is reused from disk across sessions. This also removes the out-of-memory crash from browsing several soundscapes quickly.
- The touch ripple now blooms exactly where the finger lands, on cards and background alike, including after a small drag.
- Eyes-closed breath cues keep sounding after switching to a second practice; the cue audio files are written once instead of being rewritten under the previous session's players.
- Tarot cards now carry distinct emblems: The Fool walks, Wands burn, Cups hold water, and only The Star wears a star. Long-press the miniplayer's soundscape control to jump into the Soundscapes room.
- Screen transitions fade the way the released app did: tabs crossfade and More rooms settle in over the hub, with the fade starting only once the destination has painted so a slow mount never flashes or animates a half-built screen.
- Scene elements now animate individually: forest light and breeze motes wander like fireflies, Summer Night glows drift, Airplane Cabin stars glitter while the window lights flicker, stream glints ride the current, breeze ribbons stream and undulate, and rain falls evenly across the card.
- Paused soundscapes hold perfectly still; a resting stream glint no longer drifts across a frozen card.
- The Stars header now scrolls away with the page instead of staying pinned, matching Chakras.
- Android builds target API 36 (Android 16), meeting the August 2026 Google Play requirement.

## 2.0.0 · July 2026

### Audio and listening

- Rebuilt Tones around a target Beat and Carrier while retaining advanced left/right controls from 50 to 500 Hz.
- Added a dedicated binaural-tone volume control.
- Added continuously rotating frequency orbits whose motion responds to the current frequencies and eases back to rest after pause.
- Expanded the offline soundscape library from 8 to 13 with Night Breeze, Summer Night, Distant Thunder, Airplane Cabin, and Night Train.
- Added animated scene artwork to the active soundscape panel.
- Rebalanced soundscape gains, especially the noise layers and quieter travel/night recordings.
- Replaced Distant Thunder with a bundled CC0 field recording and rebuilt Summer Night around discrete cricket chirps.
- Added independent tone, soundscape, and imported-audio lanes plus a custom sleep timer.

### Routines and miniplayer

- Added playable Morning Focus, Evening Wind-down, and Deep Sleep paths.
- Paths now advance through their frequencies automatically using background-safe timing.
- The glass miniplayer shows the path name, current frequency, live time remaining, completed steps, and unavailable-looking future steps.
- Unified tone, routine, soundscape, and imported-audio controls in one frosted-glass surface.
- Fixed first-play opacity and live backdrop blur so content behind the miniplayer remains visible as softened color.

### Breath practice

- Added optional rising, steady, and falling phase tones for eyes-closed practice.
- Made the active breathing visual itself a start/stop control.
- Added Endless alongside 5, 10, and 20-cycle targets for every practice.
- Rebuilt the mandala as a more intricate layered lotus form.
- Added calmer phase transitions and preserved the Breath library scroll position when leaving and returning.

### Chakras, Stars, and tarot

- Added actual chakra sigils to the seven-center spectrum with an animated selection plate.
- Replaced the old yearly horoscope with live Daily, Weekly, and Monthly periods.
- Added smooth zodiac palette transitions and a subtle current-reading pulse.
- Lunar Weather now shows days until the Full Moon while waxing and days until the New Moon while waning.
- Added tarot archetype and suit emblems, upright and reversed orientation, Major/All deck choices, and 3/5/7-card spreads.
- Marked Natal Chart and Compatibility as Coming Soon rather than exposing unfinished flows.

### More and reflection

- Redesigned the More hub and every room around a calmer editorial, mobile-first system.
- Added a personalized greeting, saved intent, current mood, and honest local activity signals.
- Made eligible More rooms pinnable to the navbar and added horizontal scrolling with edge affordances when shortcuts overflow.
- Added custom gratitude reminder times.
- Reworked Grounding as an animated five-step ritual.
- Added release-without-saving and private-save paths to Release the Noise.
- Made Mood day-scoped with same-day replacement, clearer history, and sparse-state handling.
- Made affirmations stable for the local day while retaining manual reroll.
- Added arrival tracking to Intentions and clearer consent controls to AI Insights.

### Visual, accessibility, privacy, and reliability

- Rebuilt all five tabs, onboarding, and More rooms with frequency-responsive gradients, interference ripples, corner ripples, and touch-born motion.
- Added a selectable still-background color.
- Replaced full-screen slides with calmer fade-and-settle transitions where appropriate.
- Added responsive phone/tablet constraints, safe-area-aware endings, improved touch targets, and clearer accessibility roles and states.
- Added Reduce Motion behavior for new motion systems.
- Added filtered anonymous Sentry diagnostics, clearer privacy disclosures, and header-based Gemini authentication so keys do not enter request URLs.
- Moved the Gemini key to native secure storage and session-only browser storage, added safe key-state guidance, and made tarot interpretation respect upright or reversed orientation.
- Prevented pinned More rooms from flashing the hub color during their first frame.
- Added gated Play review prompts, replayable onboarding, richer Feedback categories, CI, and broader unit/regression coverage.

## 1.0.5

Previous finished Android production build and comparison baseline for 2.0.0.
