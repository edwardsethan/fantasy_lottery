# Fantasy Draft Lottery

Open `index.html` in a modern browser. No installation or server is required.

Select **Lottery details** to edit the six team names and view the odds. Select **Draw the lottery** to generate the results and enter the presentation. Reveal each pick, then continue when you're ready, from 1.06 through 1.01. After the first pick, reveal the final board to see the complete order. Exit the presentation at any time and resume it from the main page. The results and completed reveals are saved in that browser, so reloading the page does not redraw the lottery. To run a fresh lottery, use **Lottery details → Start a new lottery**. Animation is minimized when your device requests reduced motion.

The presentation includes sound effects for the envelope, reveals and final board. Use **Sound On/Off** in the presentation header to mute or unmute them; your preference is saved in that browser.

Each team has an optional logo slot in **Lottery details**. Paste a direct image URL (such as a Sleeper avatar image URL) or a relative image path such as `logos/team-1.png`, then save. For local images, create a `logos` folder beside `index.html` and put your image files there. These are links to your files, not uploads, so keep the files in place. The logo preview updates when you leave the field; an unavailable image is labeled so you can correct its path. Logos and names stay attached to their original lottery positions and are saved in this browser. Images hosted online require an internet connection and are requested from their host.

The 1.01 draw uses the supplied first-pick odds. For 1.02, the first winner is removed and the remaining second-pick weights are normalized proportionally. Picks 1.03 through 1.06 are assigned to the remaining teams in their original lottery order. The draw uses the browser's cryptographic random-number generator.

Run the lottery logic tests with `node --test lottery.test.js`. The test output includes a text graph of where each team lands across 10,000 simulated lotteries. A new random seed is selected and displayed for each run; it does not affect the real browser lottery. These are overall landing percentages, so the 1.02 percentages account for which team won 1.01.