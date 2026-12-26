<p align="center"><img src="docs/img/couverture.webp" alt="One man, one hoodie, seven colours: green, mustard, navy, brick, grey, sage and black"></p>

<h1 align="center">Studio Zero</h1>

<p align="center"><b>Film a product once, in green. Show it in any colour, from any angle, in the browser.</b><br>
No 3D model. The fabric you see is the fabric that was filmed.</p>

<p align="center"><a href="https://3dstudio.byarkx.com"><b>Try it online</b></a> · <a href="README.fr.md">Version française</a></p>

<p align="center"><img src="docs/img/demo.webp" width="820" alt="A bag, a hoodie worn by a man and a sneaker turning while their colours change"></p>

<p align="center"><a href="https://3dstudio.byarkx.com/media/studio-zero.mp4"><img src="docs/img/affiche.webp" width="820" alt="Watch the film: 45 seconds, no sound"></a><br><a href="https://3dstudio.byarkx.com/media/studio-zero.mp4">Watch the film</a> (45 s, silent)</p>

This repository holds the whole machine:

- **a processing tool** (Python) that turns an ordinary video into recolourable images;
- **a complete shop** (plain JavaScript and WebGL, no framework) that uses them: 360° views, zoom, worn clips, cart.

The picture at the top is one single video of one single hoodie. Nothing was filmed seven times.

## How did you do that?

Most colour pickers put a tint over a photo, or rotate its hue. You can always tell: the old colour stays in the seams, the edges glow, skin and metal change with the fabric.

Here the old colour is **removed first**, and the new one is added afterwards.

### 1. Film it in vivid green, in front of a grey wall

Skin, white rubber, black denim and metal have one thing in common: they never contain more green than red. If the product is the only green thing in the picture, a pixel tells you by itself how much fabric it holds. No guessing, no hand-drawn mask.

### 2. Split every pixel in two

```
pixel = fabric share × fabric colour + everything else
```

The *share* is large on a lit fold, small in a crease, and zero on the skin. *Everything else* is what remains once the green has gone: skin, laces, zip, reflections.

<img src="docs/img/methode.webp" alt="Five steps: the green photo, the photo without its fabric, the outline, the fabric share, and the hoodie in navy">

From left to right: the photo, **everything else** (the hoodie is now black, not green), the **outline**, the **fabric share** with all its folds, and the result in navy.

### 3. Give the new colour back, in the browser

```glsl
colour = rest + chosen_colour * share;
```

That is nearly the whole shader ([`image.js`](boutique/src/image.js)). The green is nowhere in the files, so none of it can show up. One more line lightens the shadows of pale fabrics, because a white shirt has softer shadows than a black one.

### Why it matters

<img src="docs/img/comparaison.webp" alt="Close-up of the collar in light grey. Left: a mask and a tint, with green left in the hood and a dotted edge. Right: this method, with a clean edge">

The same photo, asked for in light grey. Left: a mask and a tint. Green stays inside the hood and along the edge. Right: this method.

<img src="docs/img/nuancier.webp" alt="Seven sneakers and seven bags in seven colours; soles, laces, zips and rings keep their own colour">

Soles, laces, zips and rings keep their own colour, because they were never fabric.

## The same idea, live

<img src="docs/img/sols.webp" alt="The same room and the same man walking through it, on checkerboard, herringbone wood, zellige and terracotta">

The room was made with a plain green floor. [`piece.py`](machine/piece.py) takes its light apart once: soft light, sunlight, window reflection, the man, and the shadow he casts. The graphics card then puts it back together over any tile:

```
floor = tile × (soft light + sun × what the man lets through) + reflection
```

A flat pattern looks like wallpaper. Three things turn it into tiling: a **mirror** (the window, the chair and his legs reflect in it, more so at a grazing angle), **thickness** (hollow joints, rounded edges that catch the light) and **laying** (each tile leans a little, so the reflection breaks at the joints). Seven floors, any colour, size and angle: [try it](https://3dstudio.byarkx.com/direct/).

The oak, marble, terracotta and cement plaster are **real photographs**, cut into planks and slabs by [`matieres.py`](machine/matieres.py): each tile draws one at random. The zellige is computed, for lack of a good enough free photograph.

**Your camera** works too: touch a brightly coloured object and pick another colour. Nothing is prepared there, and the picture never leaves your device. It works best on one vivid object in even light.

This room is an example, not a general tool: the skirting boards, the furniture legs and the perspective were read by hand on this one picture.

## Lipstick, live

<img src="docs/img/levres.webp" alt="The same mouth, bare then in rose, red, burgundy and brown; creases, highlights and teeth do not change">

Same rule: the colour of the lips is replaced, their light stays. A model finds the outline of the mouth in every frame, on the device; nothing is sent. Eight shades, from matte to glossy, on the example, your camera or a photo: [try it](https://3dstudio.byarkx.com/levres/).

On the simulated camera used in the tests (the example, moving), the colour drifts by at most 2% of the width of the mouth, at 26 frames per second on a laptop with no dedicated graphics card. A hand or a glass in front of the mouth would be painted too, and in full profile the face is no longer found: the lipstick goes away.

## In your own page

The turning article also comes as a 10 KB file with no dependency, to paste into any page: [try it](https://3dstudio.byarkx.com/module/).

```html
<script type="module" src="tour.js"></script>
<tour-couleur article="tours/bag/" couleur="#b07a48" tourne><img src="bag.jpg" alt="Bag"></tour-couleur>
```

`article` is the folder of the turn, `couleur` the colour (change the attribute and the article changes), `tourne` makes it turn by itself. The image inside stays visible if the turn cannot start. `npm run build` writes the file to `public/module/tour.js`. Host the turn on the same site as the page, or allow it with CORS.

## The parts that were hard

The formula fits on one line. Getting a clean picture took the rest of the work.

| What went wrong | Why | What fixed it |
|---|---|---|
| Light rim around a grey hoodie | the outline carried a little of the wall | compute, for each edge pixel, how much is wall, and take the wall out *before* splitting the colours |
| Pale patches on black jeans | very dark pixels have an unreliable hue | the darker the pixel, the greener it must be to count as fabric |
| A ghost where the turn closes | cross-fading two different shapes | bend one picture into the other ([`raccord`](machine/studio.py)) |
| The man jumps at the end of the turn | nobody finishes in exactly the pose they started | the page turns him one way, then back |
| 2 to 8 images per second | large images decoded on the main thread | decode in workers; lighter views while turning, full size when still |
| Jumps in Firefox | decoding slower than the turn | the turn waits for its next view; the page draws straight to the visible canvas |

### Measured

- **Leftover green:** 9 pixels in total across 980 images, none in the three 360° turns. A pixel counts when its green exceeds both red and blue by 13 out of 255.
- **Edges compared with the source video,** mean error out of 255: 4.4 to 10.9 depending on the clip.
- **Speed:** 17 to 24 views per second in Chrome on a laptop with integrated graphics, including over a connection limited to 10 Mbit/s. Firefox, without a window: 11 to 20 depending on load.

## Try it

You need [Node](https://nodejs.org) 24.2 or later. All the images are in the repository.

```bash
git clone https://github.com/MNametissa/studio-zero
cd studio-zero
npm install
npm run build
npm run serve        # http://127.0.0.1:8600
```

`npm run single` builds `boutique.html` instead: the whole shop in one 72 MB file that opens without a server or a connection.

`npm test` walks through the shop like a customer (colours, turn, zoom, cart, phone sizes) and fails if anything breaks. It uses your installed Chrome; add `-- --firefox` for Firefox.

## Use your own product

You need Python 3.12 and [ffmpeg](https://ffmpeg.org). No graphics card required.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r machine/requirements.txt
```

Try the clip supplied with the repository first. The points tell the tracker what to follow, as fractions of the first image:

```bash
python machine/studio.py film essai exemples/marche.mp4 \
  "0.42,0.6;0.85,0.42;0.42,0.25;0.72,0.15;0.3,0.725;0.13,0.675;0.847,0.54;0.66,0.64" --boucle
python machine/loupe.py boutique/media/essai.mp4 controle.png 0,10,20
```

The first command writes `boutique/media/essai.mp4`. The second makes a sheet showing it in five colours: look at it closely before going further. The tracking model (EdgeTAM, 56 MB) is downloaded on first use. Allow about half an hour for this five-second clip on a laptop processor; the tracking is kept, so later tries are faster.

For a 360° view:

```bash
python machine/studio.py tour sac my_bag.mp4 0.5,0.7 --angle
```

### Filming advice

- **Product:** one vivid, even green. Nothing else green in the picture.
- **Background:** plain light grey, evenly lit. Not white: a white sole must stand out from it.
- **Turn:** one full, continuous turn at constant speed. Turn the object, not the camera.
- **Framing:** leave room on every side. An elbow that leaves the picture is lost.
- **Resolution:** film larger than you will show. Zooming never adds detail.

### Options

| Option | Effect |
|---|---|
| `--hd=photo.jpg` | uses a large photo of the first pose when zooming on the front |
| `--angle` | constant speed in the page, even if the filmed turn was uneven |
| `--retour` | goes forwards then backwards (people) |
| `--boucle` | cuts a repeated gesture where it matches best (walking) |
| `--sans-ombre` | does not keep the shadow on the ground |
| `--lisse` | smooths small marks on a white sole, from the second take on |

## What is inside

- `machine/studio.py`: the separation, edges and loops
- `machine/piece.py`: takes the light of the room apart
- `machine/suivi.py`: reads the video and follows the subject
- `machine/loupe.py`: control sheets
- `boutique/src/`: the shop
- `boutique/media/`: the processed images and clips
- `direct/`: the live floor and camera page
- `levres/`: the live lipstick page
- `module/`: the turning article, to paste into any page
- `film/`: the presentation film, rendered frame by frame from the files of this repository (`npm run film`)
- `site/`: builds the whole site into `public/`
- `exemples/`: a source photo and a source video
- `docs/figures.py`: rebuilds the pictures on this page

Each processed image stacks three pictures: everything else, the outline, the fabric share. `tour.json` gives the number of views and the filmed colour. Code comments are in French.

## Where it could go next

Ideas, not built yet. The rule is the same each time: separate the light from the colour, then change only the colour.

- **Nails, hair:** on your own camera, like the lipstick, with a hand or head tracker.
- **Walls, façades, curtains, sofas:** one filmed room, every fabric and paint in the catalogue.
- **Cars and bikes:** one turntable shot per model; the reflections stay in *everything else*.
- **Motion design:** a real filmed gesture where colour, pattern and floor follow the edit.

## Honest limits

- **The people, the clothes, the room and the clips in this demo are generated by AI models.** They stand in for a real shoot; no real person appears. The tool itself does not generate anything: it takes a video, whatever its origin. It has not yet been tested on footage from a real camera.
- The product must be filmed in green. An existing photo of a red shirt will not work with this tool.
- It changes colours, not materials: cotton stays cotton.
- The walking clip was made in 720p and is softer than the rest.
- On the floor page, the take stops in the middle of the room: the walk-out is two filmed steps, repeated and enlarged (`piece.py --sortir`). The settings of that join only fit this take.
- Tested on WebKitGTK, an engine from the same family as Safari, but not on Safari itself nor on a real phone.
- "En Route" is a made-up shop. The prices are placeholders and orders go nowhere.

## Licences

- Code: [MIT](LICENSE).
- Demo images and videos (`boutique/media`, `direct/media`, `levres/media`, `exemples`, `docs`), except the materials below: made with AI models, supplied so that you can try the project. Replace them with your own products.
- Floor materials: [Poly Haven](https://polyhaven.com) (oak_veneer_01, terracotta_floor_tiles, clay_plaster), CC0; marble by Titus Tscharntke, “Marble blocks” and “Marble blocks pattern” on Wikimedia Commons, public domain.
- Face tracking: [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0 ([text](licences/mediapipe-APACHE-2.0.txt)).
- Fonts: Philosopher and Jost, SIL Open Font License ([texts](licences)).
- Tracking: [EdgeTAM](https://github.com/facebookresearch/EdgeTAM), Apache 2.0, downloaded separately.
