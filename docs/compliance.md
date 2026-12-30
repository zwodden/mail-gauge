# Regulatory compliance engine

This is not legal advice. A pass is not proof of compliance.

`mail-gauge compliance email.html --jurisdiction can-spam --message-type marketing --disclosure "Team-approved disclosure"` checks selected jurisdictions. Marketing and transactional messages are distinguished. Required disclosure wording is supplied by the team. PreMailCheck does not invent legal wording.

Each requirement is one of:

- automated: a content or header signal
- configurable: team-supplied disclosure text
- manual-only: a checklist item the tool cannot verify, such as consent records, lawful basis, or honouring opt-outs in time

The command prints the coverage matrix before the findings, so manual items are not silently skipped. Privacy signals from 0.3 remain available with `--region`.

## Covered regimes

Sources were checked on 2026-12-30.

| Id | Regime | Official source |
| --- | --- | --- |
| gdpr-eprivacy | GDPR and ePrivacy | https://eur-lex.europa.eu/eli/reg/2016/679/oj and https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32002L0058 |
| uk-gdpr-pecr | UK GDPR and PECR | https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/ |
| can-spam | CAN-SPAM | https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business |
| casl | CASL | https://ised-isde.canada.ca/site/canada-anti-spam-legislation/en |
| australia-spam | Australia Spam Act | https://www.acma.gov.au/spam |
| india-dpdp | India DPDP | https://www.meity.gov.in/data-protection-framework |
| brazil-lgpd | Brazil LGPD | https://www.gov.br/anpd/pt-br |
| singapore-pdpa-spam | Singapore PDPA and Spam Control Act | https://www.pdpc.gov.sg/overview-of-pdpa/the-legislation/personal-data-protection-act and https://sso.agc.gov.sg/Act/SCA2007 |
| japan-anti-spam | Japan specified electronic mail | https://www.soumu.go.jp/main_sosiki/joho_tsusin/d_syohi/m_mail.html |
| korea-network-act | South Korea advertising email | https://www.law.go.kr |
| south-africa-popia | South Africa POPIA | https://www.justice.gov.za/inforeg/ |
| ccpa-cpra | CCPA/CPRA | https://oag.ca.gov/privacy/ccpa |
| eaa | European Accessibility Act | https://eur-lex.europa.eu/eli/dir/2019/882/oj |
| gmail-bulk | Gmail sender guidelines | https://support.google.com/mail/answer/81126 |
| yahoo-bulk | Yahoo sender requirements | https://senders.yahooinc.com/best-practices/ |
| microsoft-bulk | Microsoft high-volume sender requirements | https://support.microsoft.com/en-us/outlook/fix-ndr-error-550-5-7-515-in-outlook-com |

The machine-readable matrix is `src/data/regulations.json`.
