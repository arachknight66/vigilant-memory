# Dogear activation email

Supabase Auth sends the confirmation message. The template is [confirmation.html](../supabase/templates/confirmation.html) and the subject is **Confirm your email for Dogear**.

For the hosted project, open **Authentication → Email Templates → Confirm sign up** in the Supabase dashboard. Set the subject, paste the HTML into the message body, and save. Keep the two `{{ .ConfirmationURL }}` placeholders so Supabase can insert the recipient’s confirmation link. When using a custom SMTP provider, disable click tracking on authentication links.

For local development, `supabase/config.toml` loads the same template. With the local stack running, create a test account and open its confirmation message in Mailpit.

Once installed on a hosted project, create a fresh test account and confirm that the message arrives and its button opens Dogear. The site’s confirmation return URL is `/?confirmed=1` and should be covered by the project’s allowed redirects.
