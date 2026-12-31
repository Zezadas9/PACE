package io.github.zezadas9.pace;

import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * A cor por trás da página.
 *
 * Vê-se nas barras de cima e de baixo dos telemóveis com um WebView antigo, e
 * enquanto o teclado sobe. O Capacitor usa a do tema do telemóvel, que pode ser
 * claro com a PACE escura.
 */
@CapacitorPlugin(name = "Background")
public class BackgroundPlugin extends Plugin {

    private Integer color;

    @PluginMethod
    public void set(PluginCall call) {
        color = Color.parseColor(call.getString("color"));
        getActivity().runOnUiThread(() -> {
            paint();
            call.resolve();
        });
    }

    /** O Capacitor volta a pintar quando o telemóvel muda de tema. Isto vem a seguir. */
    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        window().post(this::paint);
    }

    private void paint() {
        if (color == null) return;
        window().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
    }

    private View window() {
        return getActivity().getWindow().getDecorView();
    }
}
