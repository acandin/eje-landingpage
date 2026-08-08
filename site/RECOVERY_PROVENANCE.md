# Recovery Provenance

**Projekt:** `ki-videoanalyse.vaequestrian.ai`  
**Datum der Recovery-Baseline:** 08. August 2026  
**Autor:** Lead SRE (Manus AI)

---

## Herkunft des Payloads

Der Recovery-Payload wurde am 08. August 2026 ausschließlich durch lesende HTTP-Abfragen von der Live-Domain `https://ki-videoanalyse.vaequestrian.ai` gesichert. Der Payload entspricht dem Stand, der zu diesem Zeitpunkt über Cloudflare Pages ausgeliefert wurde. Er wurde nicht aus dem GitHub-Repository `acandin/eje-landingpage` entnommen, da der Repository-Stand signifikant vom Live-Stand abweicht.

---

## Archive und ihre SHA-256-Hashes

| Archiv | SHA-256 | Größe |
| :--- | :--- | :--- |
| `2026-08-08-live-production-snapshot.zip` | `c2aeeada70fc954b803df15da658de2518cc186c456be745b12361483f9c2be4` | 713.738 Bytes |
| `2026-08-08-live-production-validation.zip` | `71f9527819061b0a2e660e87686574ea97ddc6f179b29c7bb33cefe7808ea9bc` | 10.140.966 Bytes |
| `2026-08-08-live-production-validation-patch-01.zip` | `59dcd2762921479abe5c70d3381c783d3bc353b6785506b583300da25eaa94b3` | 2.788.900 Bytes |

---

## Payload-Dateien (6 Dateien)

| Datei | SHA-256 | Größe |
| :--- | :--- | :--- |
| `index.html` | `edf12b319754ca30fc3bf8e05fd88cf47383c75b9b7dd29e73cc156d93db9564` | 28.449 Bytes |
| `style.css` | `4c20e1f40e808e53e8cd4e22436b74d8b6a8dd3ae55341d85ac50a7e6e93050b` | 31.006 Bytes |
| `i18n.js` | `b69ff39ff8826150fddc23f00f3bbbc6b586676d31431c0fa58db84af823efcc` | 26.726 Bytes |
| `andy_avatar.jpg` | `abdb5d3fd26a793c3815bab6b8b124707fdd1f0594e29218e3c9d7fb50b5162e` | 75.244 Bytes |
| `hero_new.jpg` | `6ffab9541e5d13881748d8e41dbfd6d1ef1e325d779ec1e5989ee94c2652212d` | 202.000 Bytes |
| `robots.txt` | `ee96110037b6da1a22f210fa213eb8e3f7317c151dc6ce9df1272b940c8217b4` | 29.347 Bytes |

---

## Bekannte Abweichungen und Einschränkungen

**`images/hero2.webp` fehlt:** Die Datei ist in `index.html` (Zeile 336, Sektion `#cta-final`) als CSS-Hintergrundbild aktiv referenziert. Sie existiert weder im Snapshot noch auf dem Live-Server (Cloudflare liefert HTML-Fallback). Der Darstellungsfehler (fehlender Hintergrund) ist bekannt und wird in der Preview-Phase erwartet.

**Ungewöhnliche `robots.txt`:** Die gesicherte `robots.txt` (521 Zeilen) ist eine Mischantwort aus Cloudflare Managed Content (Zeilen 1–58) und dem vollständigen HTML-Seiteninhalt (Zeilen 60–521). Sie ist nicht als saubere `robots.txt` zu klassifizieren, wurde aber unverändert in den Recovery-Snapshot übernommen.

**Cloudflare-Edge-Artefakte:** Der Payload kann Cloudflare-spezifische Skripte und Referenzen enthalten (z.B. `cdn-cgi/challenge-platform/...`, Cloudflare Analytics Beacon). Diese sind im lokalen Test nicht funktionsfähig, beeinträchtigen aber die Kernfunktionalität nicht.

---

## Evidence Register (EV-016 bis EV-020)

| ID | Status |
| :--- | :--- |
| EV-016 | TEILWEISE BESTÄTIGT – Cloudflare-Konto ohne Dashboard-Zugriff nicht vollständig bestätigt |
| EV-017 | TEILWEISE BESTÄTIGT / PRIMÄRNACHWEIS AUSSTEHEND – Deployment-Ursprung unbekannt |
| EV-018 | VOLLSTÄNDIG BESTÄTIGT – GitHub-Repository und Branch dokumentiert |
| EV-019 | VOLLSTÄNDIG BESTÄTIGT – Live-/Repo-Divergenz und Stripe-Links nachgewiesen |
| EV-020 | TEILWEISE BESTÄTIGT – Snapshot gesichert, lokaler Test bestanden; Preview-Deployment ausstehend |

---

## Deployment Freeze

Der DEPLOYMENT FREEZE für das Produktionsprojekt `eje-landingpage` und die Domain `ki-videoanalyse.vaequestrian.ai` bleibt aktiv. Dieser Payload wird ausschließlich auf das separate Preview-Projekt `eje-recovery-preview-20260808` deployed.
