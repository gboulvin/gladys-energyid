# EnergyID

Senden Sie Ihre Energiedaten (Leistung, Verbrauch, Solarertrag...) von Gladys an [EnergyID](https://energyid.eu), die belgische Plattform zur Energieüberwachung. Das Prinzip ist das der EnergyID-Integration von Home Assistant: Messwerte werden gebündelt in die Cloud geschickt.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **EnergyID** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

1. Erstellen Sie in Ihrem EnergyID-Portal einen **Provisioning-Schlüssel** samt **Geheimnis**.
2. Geben Sie beides im Tab **Konfiguration** ein (als Geheimnisse gespeichert) und speichern Sie.
3. Klicken Sie auf **Verbindung testen**. Beim ersten Mal verlangt EnergyID, das Gerät _zuzuordnen_: Öffnen Sie den angezeigten Link, geben Sie den Code ein und ordnen Sie Gladys der richtigen Akte (Haus) zu. Klicken Sie erneut: Der Status wechselt zu _Verbunden_.

Optionale Felder: Geräte-ID und Name (bei geänderter ID ist eine neue Zuordnung nötig) sowie das Sendeintervall (standardmäßig 60 s; EnergyID kann ein eigenes vorgeben).

## Verwendung

Das Gerät **EnergyID** (im Tab Erkennung hinzufügen) zeigt, ob Gladys verbunden ist, wie viele Messwerte gesendet wurden und wie viele warten.

Eine Gladys-Integration kann nur ihre eigenen Geräte lesen. Was an EnergyID geht, bestimmen Sie daher mit Szenen (unten). Messwerte bleiben im Speicher, solange EnergyID nicht erreichbar oder das Gerät nicht zugeordnet ist (höchstens 5000), und werden so bald wie möglich gesendet. Die Daten liegen in der **Cloud**: Eine Internetverbindung ist nötig. Der Dienst ist nicht auf ein Land beschränkt.

## Szenen und Dashboards

- **Auslöser „EnergyID-Gerät zuzuordnen“**: EnergyID wartet auf die Zuordnung. Variablen: Zuordnungslink und -code.
- **Auslöser „Senden an EnergyID fehlgeschlagen“**: Zugang abgelehnt oder Netzwerkfehler; Filter nach Ursache. Variablen: Ursache und Meldung. Einmal pro Störung ausgelöst.
- **Aktion „Messwert an EnergyID senden“**: ein _Metrikschlüssel_ (Buchstaben, Ziffern, Unterstriche, z. B. `total_active_power`) und ein _Wert_ (eine Zahl oder eine Szenenvariable). Typische Szene: Auslöser „Ein Leistungssensor ändert sich“, Aktion mit dem neuen Wert. Ausgaben: Schlüssel, Wert, wartende Messwerte. Mit _Sofort senden_ entfällt das Warten auf das Intervall.
- **Aktion „Jetzt an EnergyID senden“**: Gibt zurück, ob das Senden gelang und wie viele Messwerte noch warten.
- **Widget „EnergyID-Status“**: Verbindung, Intervall, Akte, ggf. Zuordnungscode, gesendete und wartende Messwerte sowie die Schaltfläche _Jetzt senden_.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-energyid/issues).
