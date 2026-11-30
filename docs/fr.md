# EnergyID

Envoyez vos mesures d'énergie (puissance, consommation, production solaire...) de Gladys vers [EnergyID](https://energyid.eu), la plateforme belge de suivi énergétique. Même principe que l'intégration EnergyID de Home Assistant : les mesures sont poussées vers le cloud, par lots.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **EnergyID** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

1. Dans votre portail EnergyID, créez une **clé de provisionnement** et son **secret**.
2. Dans l'onglet **Configuration**, saisissez-les (stockés comme secrets), puis enregistrez.
3. Cliquez sur **Tester la connexion**. La première fois, EnergyID demande d'_associer_ l'appareil : ouvrez le lien affiché, saisissez le code et rattachez Gladys au bon dossier (maison). Cliquez à nouveau : l'état passe à _Connecté_.

Champs facultatifs : identifiant et nom de l'appareil (changer l'identifiant oblige à associer de nouveau), et intervalle d'envoi (60 s par défaut ; EnergyID peut imposer le sien).

## Utilisation

L'appareil **EnergyID** (à ajouter depuis l'onglet Découverte) indique si Gladys est connecté, combien de mesures ont été envoyées et combien attendent.

Une intégration Gladys ne peut lire que ses propres appareils : vous choisissez ce qui part vers EnergyID avec des scènes (ci-dessous). Les mesures sont gardées en mémoire tant qu'EnergyID est injoignable ou que l'appareil n'est pas associé (5000 au plus), puis envoyées dès que possible. Les données sont stockées dans le **cloud** : une connexion internet est nécessaire. Le service n'est pas limité à un pays.

## Scènes et tableaux de bord

- **Déclencheur « Appareil EnergyID à associer »** : EnergyID attend l'association. Variables : lien et code d'association.
- **Déclencheur « Échec d'envoi vers EnergyID »** : accès refusé ou erreur réseau ; filtre par cause. Variables : cause et message. Déclenché une fois par panne.
- **Action « Envoyer une mesure à EnergyID »** : une _clé de métrique_ (lettres, chiffres, tirets bas, comme `total_active_power`) et une _valeur_ (un nombre ou une variable de scène). Scène type : déclencheur « un capteur de puissance change », action avec la nouvelle valeur. Sorties : clé, valeur et mesures en attente. Cochez _Envoyer immédiatement_ pour ne pas attendre l'intervalle.
- **Action « Envoyer à EnergyID maintenant »** : indique si l'envoi a réussi et combien de mesures attendent encore.
- **Widget « État d'EnergyID »** : connexion, intervalle, dossier, code d'association si besoin, mesures envoyées et en attente, et bouton _Envoyer maintenant_.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-energyid/issues).
