# Widget Media Pipeline

Widgets ship no user photos. Love Canvas sends decimated vector strokes (Ramer–Douglas–Peucker, normalised 0–1000 grid,
eraser strokes dropped) and draws them natively (SwiftUI `Path`; Android bitmap). Pet and scene art are bundled assets.
A photo widget is `planned`; it would need signed, short-lived, size-limited image fetches and is not built.
