# Founder T1 Baseline — Implemented Corrections

**Quelle:** Founder T1 Map Correction + Implementation Authorisation v1, im aktuellen Arbeitsauftrag bereitgestellt.  
**Geltung:** Ausschließlich isolierter, nicht-produktiver Synthetic Trust Core.

| Korrektur | Implementierte T1-Baseline | Nachweis |
|---|---|---|
| 399-€-Paket | Erwarteter Mindestumfang: vier Videos. Zulässiges Maximum: sechs Videos. Video sieben wird abgewiesen. | `policy-registry.js`, `T1-S03` |
| Purchaser ≠ Rider | Erwachsenenauthorisierung vor substantieller Analyse. Der Reportempfänger wird nur aus einem expliziten Vertrags-/Autorisierungsrecord bezogen und nicht aus E-Mail oder Rolle abgeleitet. | `trust-core.js`, `T1-S02` |
| Autorisierung ausstehend | Kontrollierter passiver Upload kann als `uploaded_waiting_for_authorization` vorliegen; Analyse, Human Review zur Lieferung und Delivery sind blockiert. | `trust-core.js`, `T1-S02`, `T1-S04` |
| Minderjährige | `minor_authority_record_satisfied` ist vor substantieller Analyse und Delivery zwingend. `minorRiderObjects` wird explizit geführt und der Pending-Zustand blockiert die Verarbeitung. | `trust-core.js`, `T1-S04`, `T1-S05` |
| Input-/Grace-Policy | Input-Fenster 30 Tage; Grace 7 Tage. | `policy-registry.js`, `T1-S06` |
| Report-Link TTL | ADULT 14 Tage; MINOR 7 Tage. | `policy-registry.js`, `T1-S05`, `T1-S13` |
| Feedback / Abschluss | 49 €: sieben Tage; 149 €: zehn Tage; 399 €: keine zusätzliche Nachservice-Frage, Abschluss per Vierwochenregel. | `policy-registry.js`, `T1-S01`, `T1-S14` |
| Retention | Original audiovisuell: maximal 72 Stunden nach `derivative_validated`, ausgenommen dokumentierter Hold. Adult derivative: 30 Tage nach `fully_performed`; intentional minor derivative: 14 Tage nach `fully_performed`. | `policy-registry.js`, `T1-S14` |
| Human Review | Ausschließlich `andy_candin` kann `human_approved` setzen. Kein Deputy. Ausfall: `reviewer_unavailable` mit Delivery Hold. | `andy-review-workspace.js`, `T1-S10` |

> Diese Werte sind versionierte Founder-Policy für T1. Sie erlauben weder Produktionsverarbeitung noch die Nutzung von Stripe, Cloudflare, R2, D1, n8n, einem AI-Provider, realen Videos oder Kundendaten.
