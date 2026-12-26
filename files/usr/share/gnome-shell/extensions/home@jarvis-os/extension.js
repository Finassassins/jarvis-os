import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export default class JarvisHome extends Extension {
    enable() {
        if (!Main.layoutManager._startingUp) return;
        this._had = Main.sessionMode.hasOverview;
        Main.sessionMode.hasOverview = false;
        this._id = Main.layoutManager.connect('startup-complete', () => this._back());
    }
    _back() {
        if (this._id) { Main.layoutManager.disconnect(this._id); this._id = 0; Main.sessionMode.hasOverview = this._had; }
    }
    disable() { this._back(); }
}
