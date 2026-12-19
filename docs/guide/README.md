# User guide

`index.html` is the guide for parents, teachers and the school office. Open it in any browser; it needs no server and loads nothing from the internet. To give it to someone, send the folder with `index.html` and `images/`.

This is the first English version. The Burmese version follows after a fluent speaker has reviewed the app's wording.

## Changing it

`tools/content.mjs` holds the text and says what each picture shows. The number on a picture is the number of its step.

| You changed | Run |
| --- | --- |
| Only text | `node docs/guide/tools/build.mjs` |
| A picture, or the app looks different | `node docs/guide/tools/shots.mjs` |
| One picture | `node docs/guide/tools/shots.mjs take-attendance` |

`shots.mjs` builds the web app and starts it with a temporary database and made-up people (`tools/seed.php`). It never uses your own database. It needs PHP, Node 22 or newer, the installed packages of `backend` and `web`, and Edge or Chrome. If a button was renamed, it says which picture could not be taken.

The made-up class belongs to the demo school year 2026-2027. After March 2027, change the dates in `DemoSeeder` and `tools/seed.php` first.

Never put real people, real school names or passwords in a picture.
