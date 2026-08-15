# EJE T1 Synthetic Trust Core

Dieses Modul implementiert den **isolierten, providerunabhängigen und nicht-produktiven** EJE-T1-Trust-Core. Es verarbeitet ausschließlich in-memory synthetische Testfixtures. Es enthält weder externe API-Aufrufe noch Provider-SDKs, Credentials, Stripe-/Webhook-Anbindungen, E-Mail-Versand, Cloudflare-Bindings, D1, R2 oder reale Uploads.

## Verbindlicher T1-Umfang

Der Core modelliert einen nachweisbaren Pfad von synthetisch bestätigtem Kauf über versionierte Vertragsannahme, Entitlement, Personen-/Minderjährigenautorisierung, kontrollierten Upload, Paketvalidierung, `analysis_ready`, lokalen SyntheticLocalAdapter, Andy-only Human Review, getrenntes `ai_component_satisfied`, Delivery Guard, zeitlich begrenzte ADULT-/MINOR-Berichtszugänge, Korrekturversionen, Feedback/Abschluss und Retentionszustände.

Die Produkt- und Policy-Werte sind zentral in `src/core/policy-registry.js` versioniert. Pilot-1 enthält insbesondere die 399-€-Quote von **4–6** Videos; ein siebtes Video wird abgelehnt. Ein ausstehender Rider-/Minor-Nachweis lässt, sofern der Flow es erlaubt, nur passives synthetisches Speichern in `uploaded_waiting_for_authorization` zu. Substantive Analyse, Human Review zur Lieferung und Berichtsauslieferung bleiben gesperrt.

## Ausführen

```bash
cd portal
npm test
```

Der Testlauf umfasst `T1-S01` bis `T1-S15` sowie einen statischen Netzwerk-/Provider-Isolationsnachweis.

## Pilot-1-Human-Oversight

Ausschließlich der Actor `andy_candin` kann `human_approved` setzen. Ein nicht verfügbarer Reviewer führt zu `reviewer_unavailable` und einem Delivery Hold. Es gibt keine aktive Deputy-Rolle.

## Nicht Teil von T1

Dieses Modul ist nicht produktionsfähig freigegeben. Es nimmt keine realen Käufe, Kundendaten, Minderjährigendaten, Videos, Berichte oder Providerantworten an. Die Landingpage-Dateien `index.html`, `style.css` und `i18n.js` sind nicht Teil dieses Moduls und bleiben unverändert.
