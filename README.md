# Formula 1 in motion

A scroll-driven, interactive web page about the dynamics of Formula 1. An original 3D car (modelled in Blender, drawn with Three.js) laps an original
floodlit night circuit in real time. The page opens with a tour of the team's garage and a wind tunnel, where every part of the car can be clicked; then chapters explain the launch, top speed, braking, cornering g-forces, the
hybrid power unit, pit stops and seven decades of history. It looks like a night-race TV broadcast, with live
telemetry, live screens around the track, a timing screen and a minimap driven by a simple physics model, an autopilot that plays the page like a
film, and a start-lights reaction game.

The car and circuit are original designs. This is an independent fan project, not affiliated with Formula 1, the FIA
or any team.

The page has two graphics modes: classic (WebGL, for every browser) and ultra (WebGPU, the full car model, for strong
graphics cards), switched in the top bar.

Technical documentation is in [`docs/`](docs/DEVELOPMENT.md).
