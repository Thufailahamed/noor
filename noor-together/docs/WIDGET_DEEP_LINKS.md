# Widget Deep Links

Format `noortogether://w/<module>/<screen>?cfg=<id>&id=<id>`. Built by `widgetLink`, parsed by `routeFromWidgetLink`
(rejects anything outside `/(home|connect|play|deen|memories|future|widgets)/[a-z-]+` and any unexpected query), then
passed through the app's `safeRoute`. Navigation happens only when signed in and onboarded. A link opens a screen; it
never performs an action or grants access.
