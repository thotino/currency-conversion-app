# DECISIONS
## IDEMPOTENCE DE LA CREATION DES CONVERSIONS
_Question: Comment garantis-tu qu'une conversion n'est jamais exécutée deux fois?_

L'ordre de conversion est soumise à une machine à états strict. Une fois l'ordre de conversion créé, il a un statut `CREATED`. Il s'agit d'un état initial, unique dans le cycle de vie de l'ordre de conversion. Un worker `ConversionWorker` est dédié à la soumission de l'ordre de conversion au système bancaire.
* Fonctionnement du worker
    * récupération des ordres de conversion créés, au statut `CREATED`, avec un passage au statut `SUBMITTING`
    * soumission des ordres récupérés au partenaire bancaire (uniquement les ordres au statut `SUBMITTING`)
    * mise à jour des statuts des ordres de conversion selon la table de transitions suivante

| Etat source | Evènement | Etat cible |
|:-----:|:----:|:-----:|
| CREATED | prise en charge worker soumission à la banque | SUBMITTING |
| SUBMITTING | rejet immédiat de la soumission | REJECTED |
| SUBMITTING | crash du worker | SUBMITTING |
| SUBMITTING | succès de la soumission | SUBMITTED |
| SUBMITTING | T/O ou erreur indéterminé | UNKNOWN |

Ainsi donc, l'ordre de conversion passe par les statuts suivants: `CREATED` -> `SUBMITTING` -> `SUBMITTING`/`SUBMITTED`/`REJECTED`/`UNKNOWN`.

## DECOUPLAGE WEBHOOK ET METIER
_Question: Que se passe-t-il si le webhook arrive avant la fin de l'appel d'exécution ? Et s'il arrive deux fois?_
Lors de ma primo-implémentation, j'avais couplé le traitement des évènements avec le traitement de l'ordre de création de la conversion et effectivement, j'ai très vite constaté que certains évènements du webhook étaient reçus avant la création locale de la conversion.
J'ai pensé que toutes les opérations liés à la réception des évènements devaient être découplés des autres traitements locaux métier. Pour cela, j'ai: 
* déployé une nouvelle table (la table `events`) pour persister les évènements webhooks
* mis en place un repository et un service qui permettent d'enregistrer l'évènement émis par le webhook dès qu'il arrive
* développé un worker indépendant (`WebhooksWorker`) qui traite les évènements en attente et mets à jour les conversions suivant le statut porté l'évènement.

Ainsi, donc mon api peut recevoir l'évènement webhook, le persister, puis, le traiter ultérieurement. Si le même évènement arrive plusieurs fois, uniquement le premier est persisté car j'ai une contrainte d'unicité sur l'identifiant de l'évènement.

## CALCUL DU SOLDE
_Question: Comment un auditeur pourrait-il vérifier, six mois plus tard, le solde d'un client à une date donnée?_

Pour calculer le solde d'un utilisateur à une date donnée, il faut pouvoir "rejouer" l'historique des ordres de conversion. À partir de son solde courant et des opérations de conversion faites depuis la date donnée, on peut appliquer à rebours chaque opération au solde initial et obtenir un solde pour la date voulue.
J'ai mis en place une méthode qui, à partir d'un solde et d'une conversion, calcule un nouveau solde. Cette méthode pourra être utilisé à cette fin.

## GESTION DES MONTANTS

### Le problème
Les montants étaient des `number` JavaScript, c'est-à-dire des flottants binaires (IEEE 754). Un flottant ne représente pas exactement 0,1 : `0.1 + 0.2` vaut `0.30000000000000004`, et retirer dix fois 0,10 de 1 000 donne `998.9999999999998`.

L'arrondi passait par `parseFloat((amount * rate).toFixed(2))`. `toFixed` arrondit la valeur binaire déjà approchée, donc le sens de l'arrondi d'un demi-centime dépend du hasard de la représentation : `(1.005).toFixed(2)` donne `"1.00"`, `(1.015).toFixed(2)` donne `"1.01"`, `(10.235).toFixed(2)` donne `"10.23"`. Les soldes n'étaient jamais réarrondis, donc les erreurs s'accumulaient.

Conséquences :
* soldes affichés faux et comparaisons de solde erronées d'un centime ;
* écarts avec les montants exécutés par la banque, qui fausseraient la réconciliation ;
* historique impossible à rejouer à l'identique, ce qui empêche l'audit décrit dans « Calcul du solde ».

### Les décisions
| Décision | Pourquoi |
|:-----|:-----|
| Montants en `bigint`, en unités mineures (`10812n` = 108,12) | L'arithmétique entière est exacte et sans limite de taille. `bigint` est natif : aucune dépendance externe. |
| Nombre de décimales par devise (`CURRENCY_DECIMALS`) | Le format n'est plus figé à 2 décimales en dur. |
| Montant décimal lu depuis une chaîne (`fromDecimal`), jamais depuis un `number` | Un `number` a déjà perdu la valeur exacte avant toute conversion. |
| Taux lu depuis une chaîne, mis à l'échelle 10^8 | Un taux du partenaire a jusqu'à 6 décimales ; 8 laissent de la marge sans flottant. |
| Un seul arrondi, dans `multiplyByRate` | Une division entière finale, et nulle part ailleurs. La règle est isolée dans `divideHalfEven`. |
| Arrondi au demi pair | Règle déterministe et sans biais cumulé. À confirmer avec le partenaire (voir plus bas). |
| Montant négatif interdit dans `Money` (`InvalidMoneyAmountError`) | Une seule erreur pour tout montant invalide. Le contrôle « solde suffisant » reste une règle métier à placer avant la conversion. |
| Sérialisation en chaîne décimale (`"108.12"`) | `JSON.stringify` ne sait pas sérialiser un `bigint`, et une chaîne évite toute relecture en flottant côté client. |

Calcul de `multiplyByRate`, pour 100,00 EUR au taux 1,081234 vers USD :
```
numérateur   = 10000 (centimes EUR) × 108123400 (taux × 10^8) × 10^2 (décimales USD)
dénominateur = 10^(2 + 8)
quotient     = 10812, reste = 3 400 000 000
2 × reste < dénominateur → on garde 10812 → 108,12 USD
```
En cas d'égalité exacte (un demi-centime), le quotient est arrondi au pair : 1,00 × 1,005 donne 1,00 et 1,00 × 1,015 donne 1,02.

### Ce qui a été fait
* `Money` réécrite en `bigint` : `fromMinor`, `fromDecimal`, `add`, `subtract`, `multiplyByRate`, `isZero`, `isGreaterThanOrEqual`, `toDecimalString`, `toJSON`.
* Erreurs dédiées dans `src/errors/` : `InvalidMoneyAmountError` et `InvalidRateError`.
* 62 tests unitaires dans `api/src/entities/__tests__/Money.test.ts`, tous verts : exactitude (0,10 + 0,20 = 0,30 ; un million d'additions de 0,01), arrondis au demi pair, taux et montants invalides, sérialisation, associativité.

### Ce qu'il reste à faire
La classe `Money` est prête, mais le reste de l'API n'est pas migré : le build TypeScript ne passe pas (6 erreurs) et la création d'une cotation ne fonctionne pas. Par ordre de priorité :

1. **`QuotesService.create`** :
    * `Money.fromMinor(BigInt(amount))` interprète le montant saisi comme des centimes : 100 € devient 1,00 €. Il faut `Money.fromDecimal`, avec le montant reçu en chaîne dans `CreateQuoteDto`.
    * Les frais `fromMinor(1n)` valent 0,01 au lieu d'une unité de la devise source.
    * Le taux du partenaire arrive en `number` (la réponse de `getCurrentRates` n'est pas typée) : `multiplyByRate` plante sur `rate.split`. Il faut le convertir une fois en chaîne (`String(rate)`) et typer la réponse du client.
2. **Persistance des cotations** : les colonnes JSON reçoivent `toJSON()`, soit `"108.12"`, mais `QuotesRepository.format` et `Quote.from` relisent cette valeur comme des unités mineures. Remplacer le JSON par des colonnes `*_amount_minor BIGINT` et `*_currency`, et `rate DOUBLE PRECISION` par `NUMERIC(18,8)`, via une nouvelle migration.
3. **Soldes** : le solde initial `fromMinor(1000)` vaut 10,00 au lieu de 1 000 ; `Balance.toJSON` renvoie un `bigint` (non sérialisable) ; `Balance.ts` passe encore un `number` à `fromMinor`.
4. **Soumission au partenaire** : `ConversionsService.submitToProvider` envoie un `bigint` là où le partenaire attend un montant décimal ; convertir avec `toDecimalString()`.
5. **Webhooks** : enregistrer le `targetAmount` et le `rate` réellement exécutés et les comparer aux nôtres en unités mineures (prérequis de la réconciliation).
6. **Règle d'arrondi** : confirmer avec le partenaire qu'il arrondit aussi au demi pair ; sinon, ne modifier que `divideHalfEven`.
7. **Nettoyage de `Money.ts`** :
    * supprimer `NegativeAmountMoneyOperationError`, qui n'est plus utilisée, et son import (erreur ESLint dans le test) ;
    * supprimer le constructeur inutilisé de `Rate`, ou faire de `Rate` un vrai objet de valeur ;
    * générer `CURRENCY_REGEXPS` à partir de `CURRENCY_DECIMALS` ;
    * gérer les devises sans décimales dans `toDecimalString` (`slice(-0)` renvoie toute la chaîne).
8. **Tests** : remplacer les `toThrow()` sans classe par `InvalidMoneyAmountError` ou `InvalidRateError`, et ajouter des tests sur `Balance` et `QuotesService.create`.

## RESTE À FAIRE
_Question: Qu'as-tu volontairement laissé de côté, et que ferais-tu en priorité avec une semaine de plus?_
* Ajouter un process de réconciliation: il existe possiblement des ordres de conversion dont on n'a reçu aucun évènement webhook d'acceptation ou de mise à jour côté partenaire. Ces ordres restent donc en statut `SUBMITTED` ou `PENDING`. Il faudrait un process qui interroge leur statut chez le partenaire, compare avec leur statut actuel afin de les mettre à jour.
* Vérifier que la nouvelle conversion est possible en calculant le nouveau solde (s'assurer par exemple qu'on aura pas un solde négatif pour une devise)
* Développer une table pour les soldes par client (actualisé lors du traitement d'une conversion)
* Ajouter un process de nettoyage en BDD des cotations non consommés et des évènements traités depuis un certain temps
* Ajouter une pagination sur la route de récupération des conversions
* S'assurer que la devise source est bien différente de la devise cible
* Ajouter un process de graceful shutdown qui permettra d'arrêter proprement les workers, les connexions et le webserver
* Ajouter plus de tests unitaires sur les services et les routes
* Terminer la migration des montants en `bigint` dans le reste de l'API (voir « Gestion des montants », « Ce qu'il reste à faire »)

## AUTRES ELEMENTS DE CONTEXTE
Les entités métier qui sont manipulés par les services et les workers: 
* `Money` qui associe un montant (un `bigint` en unités mineures) et une devise ; il permet les opérations et les comparaisons financières exactes (voir « Gestion des montants »), 
* `Quote` qui représente une cotation et persisté dans la table `quotes`, 
* `Conversion` qui représente une opération de conversion, est identifié par la clé d'idempotence et persisté dans la table `conversions`, 
* `Balance` qui représente le solde d'un utilisateur, identifié par l'identifiant de ce dernier
* `Event` pour les évènements webhooks, persisté dans la table `events`
* `User` qui est une entité anémique pour désigner les clients

Les workers indépendants:
* `WebhooksWorker`: Il traite les évènements webhooks reçus et mets à jour les ordres de conversion.
* `ConversionsWorker`: Il soumet au partenaire bancaire les ordres de conversion reçus et les mets à jour.

Les hypothèses:
* Solde initial unique par client: j'ai un client unique avec un solde initial à 1000 euros, 1000 dollars et 1000 pounds.
* Frais de conversion initialisé: j'ai fixé les frais de conversion à une unité de la devise source.