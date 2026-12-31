package br.guitarrero;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Canvas;
import android.graphics.drawable.ColorDrawable;
import android.text.InputFilter;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;

/** A janela de escrever (#192): o papel e os botões são os do jogo; o campo, o cursor e o teclado, do Android. Fica no alto, para o teclado não a cobrir. */
final class DeviceSlip extends Dialog {
    private final Art art;                                  // só dela: a do jogo pinta noutra linha
    private final float s;

    /** s: quantos pontos da tela vale um do jogo; wide: a largura da tela, nas medidas do jogo; max 0: um texto comprido, em várias linhas. */
    DeviceSlip(Activity act, Art art, float s, float wide, boolean up, String title, String now, int max, Game.Answer to) {
        super(act, android.R.style.Theme_DeviceDefault_Dialog_NoActionBar);
        this.art = art; this.s = s;
        boolean many = max == 0;
        float w = Math.min(wide - 12, many ? 600 : 460), side = many ? 112 : 0, half = (w - 40) / 2, field = many ? up ? 200 : 88 : 42, h = many ? 60 + field + 14 : 156;
        final EditText e = new EditText(act);
        int kind = InputType.TYPE_CLASS_TEXT;
        if (many) kind |= InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES;
        else if (max >= Pals.LETTERS) kind |= InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_AUTO_CORRECT;
        else kind |= InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | (max == 4 ? InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS : InputType.TYPE_TEXT_FLAG_CAP_WORDS);
        if (!many) e.setSingleLine();
        e.setInputType(kind);
        e.setImeOptions((many ? 0 : EditorInfo.IME_ACTION_DONE) | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        e.setGravity(many ? Gravity.TOP : Gravity.CENTER_VERTICAL);
        e.setFilters(new InputFilter[] {new InputFilter.LengthFilter(many ? 200000 : max)});
        e.setBackground(null); e.setIncludeFontPadding(false);
        int in = Math.round(9 * s);
        e.setPadding(in, many ? in : 0, in, many ? in : 0);
        e.setTypeface(art.plain); e.setTextColor(Art.INK); e.setTextSize(TypedValue.COMPLEX_UNIT_PX, (many ? 15 : 19) * s);
        e.setContentDescription(title);
        e.setText(now); e.setSelection(e.length());
        final Runnable done = () -> { if (!isShowing()) return; dismiss(); to.got(e.getText().toString()); };
        if (!many) e.setOnEditorActionListener((v, a, k) -> { done.run(); return true; });

        FrameLayout all = new FrameLayout(act) {
            @Override protected void onDraw(Canvas c) {
                art.c = c; c.save(); c.scale(s, s);
                art.paper(0, 0, w, h);
                String[] t = art.wrap(title, 22, w - 36);
                if (t.length > 2) t = new String[] {title};
                float size = art.shrink(t, t.length > 1 ? 17 : 22, w - 36);
                for (int i = 0; i < t.length; i++) art.text(t[i], w / 2, t.length > 1 ? 21 + i * 19 : 31, size, Art.RED, 0, true, false);
                art.round(15, 51, w - side - 30, field + 2, 7, e.hasFocus() ? Buttons.BLUE : Art.INK);
                art.round(17, 53, w - side - 34, field - 2, 5, 0xfffff3d2);
                c.restore();
            }
        };
        all.setWillNotDraw(false);
        put(all, e, 16, 52, w - side - 32, field);
        float by = many ? 52 : 104, bx = w - side - 6, bw = many ? side - 10 : half;
        View no = key(act, "Voltar", false, this::cancel), yes = key(act, "Pronto", true, done);
        put(all, no, (many ? bx : 16) - 6, by - 6, bw + 12, 54);
        put(all, yes, (many ? bx : 24 + half) - 6, (many ? by + 46 : by) - 6, bw + 12, 54);
        e.setOnFocusChangeListener((v, f) -> all.invalidate());
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        setContentView(all, new FrameLayout.LayoutParams(Math.round(w * s), Math.round(h * s)));
        Window win = getWindow();
        win.setBackgroundDrawable(new ColorDrawable(0));
        win.setGravity(Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        win.setLayout(Math.round(w * s), Math.round(h * s));
        WindowManager.LayoutParams p = win.getAttributes();
        p.y = Math.round((up ? 40 : 4) * s); p.dimAmount = 0.6f;
        win.setAttributes(p);
        win.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        e.requestFocus();
    }
    private void put(FrameLayout all, View v, float x, float y, float w, float h) {
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(Math.round(w * s), Math.round(h * s));
        p.leftMargin = Math.round(x * s); p.topMargin = Math.round(y * s);
        all.addView(v, p);
    }
    /** Um botão do conjunto, com 6 de folga em volta para o contorno do foco. */
    private View key(Activity act, final String name, final boolean main, final Runnable go) {
        View v = new View(act) {
            @Override protected void onDraw(Canvas c) {
                float w = getWidth() / s - 12;
                boolean down = isPressed();
                art.c = c; c.save(); c.scale(s, s);
                Buttons.box(art, 6, 6, w, 42, main, false, down, false, isFocused() ? Buttons.BLUE : 0);
                Buttons.label(art, name, 6, 6, w, 42, main ? 20 : 17, main, Buttons.ink(main, false, down, false));
                c.restore();
            }
            @Override protected void drawableStateChanged() { super.drawableStateChanged(); invalidate(); }
            @Override public CharSequence getAccessibilityClassName() { return "android.widget.Button"; }
        };
        v.setContentDescription(name);
        v.setFocusable(true); v.setClickable(true);
        v.setOnClickListener(x -> go.run());
        return v;
    }
}
