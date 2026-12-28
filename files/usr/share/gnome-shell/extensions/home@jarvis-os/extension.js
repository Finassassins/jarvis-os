import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// At log-in, go straight to the home screen. Extensions can load before or after the desktop decides to open its
// overview, so this both asks it not to and closes it if it already has.
export default class JarvisHome extends Extension {
    enable() {
        if (!Main.layoutManager._startingUp) { if (Main.overview.visible) Main.overview.hide(); return; }
        this._had = Main.sessionMode.hasOverview;
        Main.sessionMode.hasOverview = false;
        this._id = Main.layoutManager.connect('startup-complete', () => { this._back(); if (Main.overview.visible) Main.overview.hide(); });
    }
    _back() {
        if (this._id) { Main.layoutManager.disconnect(this._id); this._id = 0; Main.sessionMode.hasOverview = this._had; }
    }
    disable() { this._back(); }
}
