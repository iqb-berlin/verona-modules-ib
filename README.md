# verona-modules-ib

Machbarkeitsstudie eines Item-Builder-Players für Verona.

## Konzept

Die DIPF-Itemplayer-Runtime und die Aufgaben-_inhalte_ müssen aus der selben Quelle 
nachgeladen werden. Dazu wird alles, was benötigt wird, in ein itcr-Paket gepackt.
Der Player und die Unit-Definition (aus Testcentersicht) sind dann nur ganz
dünne Layer - das Wesentliche befindet sich in dem Paket.

Für jedes Booklet mit IB-Inhalten wird ein solches Paket benötigt.


## Vorgehensweise

1. clone this repo (including submodules!)
2. copy items (as zip) to units
3. `npm run build`
4. in dist you find
 * the player
 * a package containing your units and the IB-runtimes
 * sample unit-xml, testtaker-xml and booklet-xml file for iqb-testccenter
5. edit xmls as desired
6. upload everything to testcenter

## Gespeicherte Eingaben wiederherstellen

Für die DIPF-Laufzeit 9.9.0 kann der Host die gesammelten `unitState.dataParts` beim
nächsten `vopStartCommand` mit derselben Unit-Definition zurückgeben. Die vorhandenen
Blöcke `variables` und `scores` behalten ihr Format. Der zusätzliche Block `ibTaskState`
enthält den JSON-serialisierten Laufzeitzustand mit der zugehörigen Definition. Bei
der Auswertung ist er als interner Zustand zu behandeln. Er enthält auch Freitext,
Interaktionsdaten und Darstellungszustände. Beim Speichern gelten die gleichen
Zugriffsbeschränkungen und Löschfristen wie für die Antworten.

Der Player prüft Paket, Ordner, Laufzeitversion, Scope, Item und Task und übergibt den
Zustand zwischen `addItem` und `startTask` an die Laufzeit. Ein unpassender oder
unvollständiger Zustandsblock stoppt den Start mit `invalid-task-state`. Dadurch meldet
der Player keine Startwerte über einen abgelehnten Zustand. Geänderte Aufgabeninhalte
sollten eine eigene Paketkennung erhalten.

Bei älteren Daten ohne `ibTaskState` können nur eindeutig zugeordnete Ganzzahlen
aus `variables` wiederhergestellt werden. Eingaben ohne gespeicherte Variable fehlen
in alten Daten. Das reguläre Abfrageintervall beträgt 2,5 Sekunden. Bei gleicher
Origin fordert der Player nach Eingaben zusätzlich zeitnah einen Zustand an.
Nur bereits beim Host eingegangene Daten lassen sich bei einem Abbruch wiederherstellen.

Der Player meldet `supportsReplaySnapshot` und `snapshotRequestIds` beim Start.
Diese optionalen Erweiterungen erlauben dem Host, vor einem Framewechsel für
9.9.0 eine letzte Abfrage mit `type: 'iqbReplaySnapshotRequest'`, der
`sessionId` und einer eindeutigen `requestId` zu senden. Erst die
Zustandsmeldung mit entsprechender `snapshotRequestId` bestätigt die Abfrage.

Die Tests laufen mit `node --test test/task-state.test.js` ohne externe DIPF-Laufzeit.
Für einen manuellen Test eine Aufgabe mit Textfeld und Checkbox laden, beide bearbeiten,
den nächsten Datenblock abwarten und damit eine neue Sitzung starten.

## Features

| Feature                                    | IB    | V/ITC  | Status                                                                  |
|--------------------------------------------|-------|--------|-------------------------------------------------------------------------|
| Aufgabe Anzeigen                           | Ja    | Ja     | Done                                                                    |
| Neue Aufgabe im selben Player Laden        | Ja    | Ja     | TODO                                                                    |
| Unit-Navigation aus der Aufgabe heraus     | Ja    | Ja     | Done                                                                    
| Unit-Navigation von außen                  | Ja    | Ja     | TODO                                                                    
| Seiten-Navigation von außen                | Nein? | Ja     | TODO (Absprechen: ib-tasks auf verona-pages mappen)                     
| Paginations-Modi                           | Nein  | Ja     | Unmöglich (würde für nur für bestimmte Items funktionieren)      
| presentationProggress / responseProgress   | Nein? | Ja     | Prüfen (aus dem scoring abgeifen ggf.)                                  
| VariablenState NOT_REACHED / DISPLAYED     | Nein? | Ja     | Prüfen (ebenso)                                                         
| Eingaben wegspeichern                      | Ja    | Ja     | Done                                                                    |
| Logs wegspeichern                          | Ja    | Ja     | TODO                                                                    |
| Eingaben/Aufgabenzustand wiederherstellen  | Ja    | Ja     | Laufzeit 9.9.0, siehe oben                                              |
| Replay                                     | Ja    | Nein   |                                                                         |
| Fokus tracken                              | Nein  | Ja     | Wahrscheinlich unmöglich ohne Anpassung der IB-Runtime                  |
| Print-Modus                                | Nein  | Ja     | (wird auf DIPF seite eventuell entwickelt)                              |
| Vorladen von Bibliotheken und Inhalten     | Nein  | Ja     | Nur möglich durch größere Umbauten im Testcenter *) **)                 |
| Trennung von Runtime und Aufgabeninhalten  | Ja    | Ja     | Wahrscheinlich unmöglich ohne Anpassung der IB-Runtime
| Mit spezifischem Task starten              | Ja    | (Nein) | TODO                                                                    
| Scores wegspeichern                        | Ja    | (Nein) | Ja, aber Scoreformat nicht ohne weiteres als IQB-Variablen verständlich 
| mathJax Bibliothek nutzen                  | Ja    | Ja     | TODO                                                                    


*) entweder Vorladen durch Nutzung vom Browsercache oder Einsatz von Webworker
**) sollte das config eigentlich sagen

## Weitere Fragen mit auswirkungen auf Verona

## ServiceWorker
- Runtime meldet: "SW installation SW not present or not prod env. Install SW:. app can NOT be used in offline mode!"
Wofür braucht man den? Braucht man den wirklich?
Ggf. Anpassung der TC-Architektur

## 
