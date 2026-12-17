diff --git a/app.js b/app.js
--- a/app.js
+++ b/app.js
@@
-                vote
+                feedback: vote === "unlike" ? "dislike" : "like"
@@
-                if (planData.success === true &&
+                if (planData.success === true &&
                     ["FREE", "PRO", "ULTRA"].includes(
                         String(planData.plan || "").toUpperCase()
                     )
                 ) {
                     AITHER.profile.plan =
                         String(planData.plan).toUpperCase();
+                    // OWNER/ADMIN full access is granted only from the
+                    // authenticated server response, never user_metadata.
+                    AITHER.ModelSelector?.setAccessContext?.(
+                        planData.role,
+                        planData.fullAccess === true
+                    );
+                } else {
+                    AITHER.ModelSelector?.setAccessContext?.("USER", false);
                 }
+            } else {
+                AITHER.ModelSelector?.setAccessContext?.("USER", false);
             }
         }
     } catch (error) {
         console.error("[AITHER PLAN FETCH]", error);
         AITHER.profile.plan = "FREE";
+        AITHER.ModelSelector?.setAccessContext?.("USER", false);
     }
