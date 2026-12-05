# Mega Droid: changelog for CrazyGames review

Fixes for the issues raised in the last review round and by our own QA.

## Reviewer feedback

### `setItem()` frequency
- Writes to the CrazyGames Data module (`sdk.data.setItem`) are now spaced at least 30 seconds apart.
- Progress is saved every 30 seconds, when a boss is killed, and when a level is exited once the special weapon tutorial is done.
- Only a "Reset progress" bypasses the 30 s spacing. A closing page still flushes once and can write earlier.
- Unchanged values are still skipped, so repeated saves send nothing.

### Esc used as a functional key
- Esc no longer opens the pause menu. It stays free for leaving fullscreen.
- The pause menu opens with **P**, which also closes it. The HUD key hint and the controls text now show P in all 39 languages.
- Esc still closes an open pause menu or dialog. It never opens one.
- The Exit game button is removed from the pause menu, since Esc now leaves fullscreen.
- The Android back button still pauses a mission.

### Default scrollbar
- Every scrollable area uses one styled scrollbar that matches the game UI: a dark rail with a cyan thumb that brightens on hover.
- Firefox gets a thin cyan equivalent.
- The scrollbar is always visible when content is cut off, including on phones.

### Interstitial placement
- The interstitial now plays when a new level has loaded and before play starts. This covers levels started from the 3D lab, such as the Scrapyard and Blaze Master.
- The result screen no longer shows an ad when the player taps Continue.
- Resuming a mission after a reload does not show an ad.
- The existing pacing rules still decide whether an ad runs.

### Broken pop-up layout on iPad
- Pop-ups such as the Store and Armory could pan sideways and cut off their content in Safari on iPad.
- Horizontal scrolling is now blocked in the lab panels and in modal content, so the layout stays inside its frame.
- I could not reproduce this in Chrome, so the fix is untested on a real iPad.

## Banner ads
- CrazyGames responsive banners now show beside the Armory, Smithy (Forge) and Chip lab panels. In the QA stage environment the banner appeared in the Armory, Forge and Chip lab.
- The banner is requested only after its container exists in the page. An earlier build asked the SDK for the ad in the same moment the container was drawn, so the SDK never found it and no request was made.
- Landscape and tablet screens get a banner sized to the free space under the character. Upright tablets (820 px wide or more) get one in a strip under the top bar. Upright phones show no banner, because Flux fills that space.
- On short landscape screens the level badge moves above the banner while one is showing, so the two never overlap.
- In one QA pass the Chip lab banner did not appear on the first open and showed on the second. I did not find a cause.

## Other fixes
- On tablets (large touch screens) the buttons in the top right of the lab (gift, bolts, leaderboard, settings) and the mute, help and pause buttons in missions are about 40% larger, so they are easier to tap.
- The "Complete N more mission to unlock" hint no longer has a doubled border. Its frame was drawn by two nested elements.
- The French and Chinese voice-overs are left out of the CrazyGames build, because the portal limits an upload to 1500 files. A test build came to 1213 files. French and Chinese players in that build get the existing English-voice opt-in prompt. Other portal builds are unchanged.

## Mobile landscape (iPhone)
- Menus and pop-ups are drawn about 25% smaller on a phone held sideways, with smaller type and padding. Desktop, iPad and upright phones are unchanged.
- The three Options buttons (Replay intro, Reset progress, Close) fit in one row, German included.
- The tutorial checklist overlapped the Shield button. On short landscape screens it now lies along the top edge under the status buttons. Checked at 844×390, 568×320 and 932×430.
