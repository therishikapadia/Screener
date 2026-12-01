package com.screener.app;

import android.os.Build;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/** Fingerprint / face / device-credential unlock via androidx.biometric. Always resolves (never rejects). */
@CapacitorPlugin(name = "BiometricAuth")
public class BiometricAuthPlugin extends Plugin {

    private static final int AUTH_WITH_CREDENTIAL = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        ? BiometricManager.Authenticators.BIOMETRIC_STRONG
            | BiometricManager.Authenticators.BIOMETRIC_WEAK
            | BiometricManager.Authenticators.DEVICE_CREDENTIAL
        // BIOMETRIC_STRONG | DEVICE_CREDENTIAL is unsupported on API 28-29; WEAK | CREDENTIAL works on all levels.
        : BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    private static final int AUTH_BIOMETRIC_ONLY = BiometricManager.Authenticators.BIOMETRIC_WEAK;

    /** Picks the best supported authenticator set, or returns the failure status of the fallback. */
    private int[] resolveAuthenticators() {
        BiometricManager bm = BiometricManager.from(getContext());
        int status = bm.canAuthenticate(AUTH_WITH_CREDENTIAL);
        if (status == BiometricManager.BIOMETRIC_SUCCESS) {
            return new int[] { AUTH_WITH_CREDENTIAL, status };
        }
        int bioStatus = bm.canAuthenticate(AUTH_BIOMETRIC_ONLY);
        return new int[] { AUTH_BIOMETRIC_ONLY, bioStatus };
    }

    private static String reasonFor(int status) {
        switch (status) {
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                return "none_enrolled";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                return "no_hardware";
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                return "unavailable";
            case BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED:
                return "security_update_required";
            case BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED:
                return "unsupported";
            default:
                return "unavailable";
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        int[] r = resolveAuthenticators();
        JSObject ret = new JSObject();
        boolean ok = r[1] == BiometricManager.BIOMETRIC_SUCCESS;
        ret.put("available", ok);
        if (!ok) ret.put("reason", reasonFor(r[1]));
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticate(final PluginCall call) {
        final int[] r = resolveAuthenticators();
        if (r[1] != BiometricManager.BIOMETRIC_SUCCESS) {
            resolveFailure(call, reasonFor(r[1]));
            return;
        }
        final FragmentActivity activity = getActivity();
        if (activity == null) {
            resolveFailure(call, "no_activity");
            return;
        }
        final String title = call.getString("title", "Unlock Screener");
        final String subtitle = call.getString("subtitle");
        final int authenticators = r[0];

        call.setKeepAlive(true);
        final AtomicBoolean done = new AtomicBoolean(false);

        activity.runOnUiThread(() -> {
            try {
                BiometricPrompt prompt = new BiometricPrompt(
                    activity,
                    ContextCompat.getMainExecutor(activity),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            if (!done.compareAndSet(false, true)) return;
                            JSObject ret = new JSObject();
                            ret.put("success", true);
                            finish(call, ret);
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            if (!done.compareAndSet(false, true)) return;
                            JSObject ret = new JSObject();
                            ret.put("success", false);
                            ret.put("error", errorName(errorCode, errString));
                            ret.put("code", errorCode);
                            finish(call, ret);
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            // Non-terminal (e.g. unrecognised finger); the prompt stays open for retry.
                        }
                    }
                );

                BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setAllowedAuthenticators(authenticators);
                if (subtitle != null && !subtitle.isEmpty()) info.setSubtitle(subtitle);
                if ((authenticators & BiometricManager.Authenticators.DEVICE_CREDENTIAL) == 0) {
                    info.setNegativeButtonText("Cancel");
                }
                prompt.authenticate(info.build());
            } catch (Exception ex) {
                if (!done.compareAndSet(false, true)) return;
                JSObject ret = new JSObject();
                ret.put("success", false);
                ret.put("error", ex.getMessage() != null ? ex.getMessage() : "exception");
                finish(call, ret);
            }
        });
    }

    private void finish(PluginCall call, JSObject ret) {
        call.setKeepAlive(false);
        call.resolve(ret);
        getBridge().releaseCall(call);
    }

    private static void resolveFailure(PluginCall call, String error) {
        JSObject ret = new JSObject();
        ret.put("success", false);
        ret.put("error", error);
        call.resolve(ret);
    }

    private static String errorName(int code, CharSequence msg) {
        switch (code) {
            case BiometricPrompt.ERROR_USER_CANCELED:
                return "user_cancel";
            case BiometricPrompt.ERROR_NEGATIVE_BUTTON:
                return "negative_button";
            case BiometricPrompt.ERROR_CANCELED:
                return "canceled";
            case BiometricPrompt.ERROR_LOCKOUT:
                return "lockout";
            case BiometricPrompt.ERROR_LOCKOUT_PERMANENT:
                return "lockout_permanent";
            case BiometricPrompt.ERROR_TIMEOUT:
                return "timeout";
            case BiometricPrompt.ERROR_NO_BIOMETRICS:
                return "none_enrolled";
            case BiometricPrompt.ERROR_HW_NOT_PRESENT:
                return "no_hardware";
            case BiometricPrompt.ERROR_HW_UNAVAILABLE:
                return "unavailable";
            case BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL:
                return "no_device_credential";
            default:
                return msg != null ? msg.toString() : ("error_" + code);
        }
    }
}
