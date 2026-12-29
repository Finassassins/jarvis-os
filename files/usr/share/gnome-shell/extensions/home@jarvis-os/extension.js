import Clutter from 'gi://Clutter';
import Mtk from 'gi://Mtk';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const isHome = (w) => w.title === 'Jarvis' && w.is_fullscreen();

// At log-in, go straight to the home screen. Extensions can load before or after the desktop decides to open its
// overview, so this both asks it not to and closes it if it already has.
export default class JarvisHome extends Extension {
    enable() {
        try { this._openRow(); } catch (e) { logError(e, 'Jarvis OS: the open windows row'); }   // never worth losing the desktop over
        if (!Main.layoutManager._startingUp) { if (Main.overview.visible) Main.overview.hide(); return; }
        this._had = Main.sessionMode.hasOverview;
        Main.sessionMode.hasOverview = false;
        this._id = Main.layoutManager.connect('startup-complete', () => { this._back(); if (Main.overview.visible) Main.overview.hide(); });
    }
    _back() {
        if (this._id) { Main.layoutManager.disconnect(this._id); this._id = 0; Main.sessionMode.hasOverview = this._had; }
    }

    // While the top of the home screen can be seen, every window that isn't in front has a button there. Press one to bring it back.
    _openRow() {
        this._row = new St.BoxLayout({visible: false, reactive: false});
        Main.layoutManager.addTopChrome(this._row);
        const soon = () => { if (!this._later) this._later = global.compositor.get_laters().add(1 /* before the next picture */, () => { this._later = 0; this._draw(); return false; }); };
        this._watch = [[global.display, ['notify::focus-window', 'window-created', 'workareas-changed', 'grab-op-end']], [global.window_manager, ['minimize', 'unminimize', 'map', 'destroy', 'size-changed']], [Main.overview, ['showing', 'hidden']]]
            .flatMap(([o, names]) => names.map((n) => [o, o.connect(n, soon)]));
        soon();
    }
    _draw() {
        const row = this._row; if (!row) return;
        row.destroy_all_children();
        const f = global.display.focus_window, all = global.get_window_actors().map((a) => a.meta_window), home = all.find(isHome);
        const others = all.filter((w) => w !== home && w !== f && w.get_window_type() === 0 && !w.skip_taskbar).sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
        const m = home ? home.get_frame_rect() : null, top = m && new Mtk.Rectangle({x: m.x, y: m.y, width: m.width >> 1, height: Math.round(m.height / 11)});   // where the buttons go
        const clear = home && (!f || f === home || !all.some((w) => w !== home && !w.minimized && w.get_window_type() === 0 && w.get_frame_rect().overlap(top)));
        row.visible = !!clear && !Main.overview.visible && others.length > 0;
        if (!row.visible) return;
        const z = Math.min(m.width / 1440, m.height / 810), shown = others.slice(-3), px = (n) => Math.round(n * z);   // the page is zoomed the same way
        row.set_position(m.x + px(180), m.y + px(26)); row.style = `spacing: ${px(8)}px;`;
        for (const w of shown) {
            const app = Shell.WindowTracker.get_default().get_window_app(w), name = app ? app.get_name() : w.title || 'Window';
            const b = new St.Button({reactive: true, can_focus: true, track_hover: true, accessible_name: `Bring back ${name}`}), box = new St.BoxLayout({style: `spacing: ${px(7)}px;`});
            const paint = () => { b.style = `height: ${px(42)}px; padding: 0 ${px(12)}px; border-radius: ${px(10)}px; border: 1px solid ${b.hover ? '#5CE1F0' : '#3A5870'}; background-color: ${b.hover ? '#15293A' : '#0F2233'}; color: #EDF5F8; font-family: Inter, "Adwaita Sans"; font-size: ${px(13)}px; font-weight: 500;`; };
            if (app) box.add_child(new St.Icon({gicon: app.get_icon(), icon_size: px(18), y_align: Clutter.ActorAlign.CENTER}));
            const l = new St.Label({text: name, y_align: Clutter.ActorAlign.CENTER, style: `max-width: ${px(76)}px;`}); l.clutter_text.ellipsize = Pango.EllipsizeMode.END; box.add_child(l);
            b.set_child(box); paint(); b.connect('notify::hover', paint); b.connect('clicked', () => Main.activateWindow(w)); row.add_child(b);
        }
    }

    disable() {
        this._back();
        for (const [o, id] of this._watch || []) o.disconnect(id);
        this._watch = null;
        if (this._later) { global.compositor.get_laters().remove(this._later); this._later = 0; }
        if (this._row) { Main.layoutManager.removeChrome(this._row); this._row.destroy(); this._row = null; }
    }
}
