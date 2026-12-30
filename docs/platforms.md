# Platform support matrix

PreMailCheck checks only syntax and platform rules that official documentation supports. Depth is the set of checks that run when the platform is detected or selected with `--esp`.

| Platform | Detection | What is checked | Official source |
| --- | --- | --- | --- |
| Marketo | `{{lead.}}`, Email 2.0 classes | Tokens, defaults, `mktoText`, modules, containers, variables | Adobe Marketo email template docs, already covered in 0.1 |
| Eloqua | `eloquaemail`, `~~eloqua` | Field-merge spans must be non-empty; URL merges must use `~~eloqua..type--emailfield..syntax--[name]~~` | [Oracle Eloqua field merges](https://docs.oracle.com/en/cloud/saas/marketing/eloqua-user/Help/EmailEditing/Tasks/AddingFieldMergesToEmails.htm) |
| Salesforce Marketing Cloud | `%%` personalization and AMPscript | Balanced `%%[` / `%%=` blocks; marketing footer should include `%%unsub_center_url%%` | [Personalization strings](https://help.salesforce.com/s/articleView?id=mc_es_available_personalization_strings.htm&language=en_US&type=5), [AMPscript](https://developer.salesforce.com/docs/marketing/marketing-cloud-ampscript/guide/mc-ampscript-guide-language-basics-personalization-strings.html) |
| HubSpot | `contact.`, `unsubscribe_link`, `site_settings.` | Coded emails need an unsubscribe variable and company address variables | [HubL variables](https://developers.hubspot.com/docs/cms/reference/hubl/variables) |
| Braze | `{{${...}}}` | Standard attributes use `{{${first_name}}}`; unsubscribe URL uses `{{${set_user_to_unsubscribed_url}}}` | [Supported personalization tags](https://www.braze.com/docs/user_guide/personalization_and_dynamic_content/liquid/supported_personalization_tags/) |
| Klaviyo | `{% unsubscribe %}`, `person.` | Marketing emails need an unsubscribe tag; `href` must use `{% unsubscribe_link %}` | [Unsubscribe links](https://help.klaviyo.com/hc/en-us/articles/115006054267), [tag reference](https://help.klaviyo.com/hc/en-us/articles/4408802648731) |
| Iterable | `{{unsubscribeUrl}}` | Marketing emails should include `unsubscribeUrl`, `unsubscribeMessageTypeUrl`, or `hostedUnsubscribeUrl` | [Built-in merge tags](https://support.iterable.com/hc/en-us/articles/206514205-Handlebars-Reference-Built-In-Merge-Tags) |
| Pardot / Account Engagement | `{{Recipient.}}` | HML fields, no mix with legacy `%%` tags, conditionals nest at most 3 levels | [HML merge fields](https://help.salesforce.com/s/articleView?id=pardot_handlebars_merge_fields.htm&language=en_US&type=5), [HML conditionals](https://help.salesforce.com/s/articleView?id=sf.pardot_hml_conditional.htm&language=en_US&type=5) |

These checks do not render the platform, call its API, or prove that a send-time footer setting is enabled.

## Rendering adapters

Self-hosted screenshot adapters and what was actually verified are listed in [`render.md`](render.md). Native clients can use the local IMAP mailbox. Gmail web, Outlook.com, and Yahoo web are experimental and unverified. PreMailCheck does not claim a Litmus-equivalent client farm.
