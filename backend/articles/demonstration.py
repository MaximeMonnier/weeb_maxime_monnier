"""Les articles de démonstration : sujets, catégories et textes publiés par peupler_articles."""

# Jamais après « de » ou « à » ni sujet d'un verbe : « de le mode sombre » sortirait tel quel.
TOPICS = (
    ("l'accessibilité", "accessibilite.jpg", "design"),
    ("le mode sombre", "mode-sombre.jpg", "design"),
    ("la performance d'une page", "performance.jpg", "performance-et-referencement"),
    ("le référencement naturel", "referencement.jpg", "performance-et-referencement"),
    ("les formulaires", "formulaires.jpg", "qualite"),
    ("la typographie", "typographie.jpg", "design"),
    ("le design responsive", "responsive.jpg", "design"),
    ("les tests automatisés", "tests.jpg", "qualite"),
    ("la sécurité des mots de passe", "mots-de-passe.jpg", "securite-et-deploiement"),
    ("le déploiement continu", "deploiement.jpg", "securite-et-deploiement"),
)

CATEGORIES = (
    ("Design", "design"),
    ("Performance et référencement", "performance-et-referencement"),
    ("Qualité", "qualite"),
    ("Sécurité et déploiement", "securite-et-deploiement"),
)

ANGLES = (
    (
        "Premiers pas : {topic}",
        "\n\n".join((
            "Ce billet s'adresse à qui découvre {topic} et ne sait pas par où commencer. "
            "Plutôt qu'une liste exhaustive de règles, il propose trois habitudes simples à "
            "prendre dès la première maquette, puis un exercice à refaire sur un projet "
            "existant.",
            "## Pourquoi s'y mettre tôt",
            "Reporter un sujet comme {topic} en fin de projet coûte presque toujours plus cher "
            "que de l'intégrer dès le départ. Les choix faits dans les premières maquettes se "
            "retrouvent ensuite dans chaque écran : les corriger tard oblige à reprendre du "
            "code déjà relu, testé et livré.",
            "## Trois habitudes à prendre",
            "Rien d'héroïque ici : trois réflexes qui tiennent en quelques minutes par jour.",
            "- **Regarder avant d'écrire** : avant de coder un écran, prendre deux minutes "
            "pour se demander ce qu'il change pour {topic}.\n"
            "- **Noter ce qui coince** : une ligne dans le ticket suffit, elle évite de "
            "redécouvrir le même problème un mois plus tard.\n"
            "- **Montrer le résultat** : une capture ou une courte démonstration en revue de "
            "code rend le sujet concret pour toute l'équipe.",
            "## Un exercice pour commencer",
            "Choisissez une page existante de votre projet, la plus visitée de préférence. "
            "Relisez-la en gardant en tête {topic}, notez trois points à améliorer, puis "
            "corrigez le plus simple des trois. L'objectif n'est pas la perfection, mais un "
            "premier pas mesurable, que l'on pourra comparer au suivant.",
            "## En résumé",
            "Commencer petit, mais commencer tôt : c'est la seule règle à retenir de ce billet.",
        )),
    ),
    (
        "Cinq idées reçues sur {topic}",
        "\n\n".join((
            "Trop tôt, trop cher, trop technique : les objections contre {topic} reviennent "
            "dans presque toutes les équipes. La plupart ne résistent pourtant pas à un examen "
            "attentif. Nous en avons retenu cinq, entendues en réunion comme en revue de code.",
            "## Les cinq idées reçues",
            "1. **« C'est pour plus tard »** : plus tard, le code est écrit, relu et livré ; "
            "chaque correction coûte alors le double.\n"
            "2. **« Personne ne le demande »** : les utilisateurs signalent rarement ce qui "
            "leur manque, ils partent simplement.\n"
            "3. **« C'est le travail d'un spécialiste »** : les bases s'apprennent en quelques "
            "heures et couvrent l'essentiel des cas.\n"
            "4. **« Ça ralentit l'équipe »** : une fois l'habitude prise, le surcoût disparaît "
            "presque entièrement.\n"
            "5. **« Nos outils le font pour nous »** : un outil signale des erreurs, il ne "
            "prend aucune décision à notre place.",
            "## Ce qu'elles oublient",
            "Toutes ces objections traitent {topic} comme une option que l'on ajoute à la fin. "
            "En pratique, c'est une qualité du produit au même titre que sa vitesse ou sa "
            "clarté : elle se construit écran après écran, et se perd de la même façon.",
            "## Comment en parler en équipe",
            "Plutôt que de convaincre par principe, mieux vaut partir d'un exemple tiré du "
            "projet lui-même. Un écran corrigé, avec un avant et un après, pèse plus lourd "
            "qu'une présentation générale. C'est aussi l'occasion de fixer ensemble une règle "
            "simple, écrite dans le guide de contribution.",
            "## En résumé",
            "Une idée reçue tient rarement face à un exemple concret : commencez par en "
            "montrer un.",
        )),
    ),
    (
        "Retour d'expérience : {topic}",
        "\n\n".join((
            "Il y a six mois, notre équipe a choisi de traiter {topic} comme une priorité, et "
            "non plus comme une case à cocher en fin de sprint. Voici ce que ce choix a changé "
            "dans notre façon de travailler, et ce que nous ferions autrement.",
            "## Le point de départ",
            "Avant ce changement, le sujet n'apparaissait qu'en fin de projet, sous forme "
            "d'une liste de corrections faites dans l'urgence. Chacun savait qu'il aurait "
            "fallu s'y prendre plus tôt, mais personne n'en avait la responsabilité.",
            "## Ce qui a changé",
            "- **Les revues de code** : chaque demande de fusion précise désormais son effet "
            "sur {topic}.\n"
            "- **Les maquettes** : les cas difficiles sont dessinés dès le départ, plus "
            "seulement le cas idéal.\n"
            "- **Le dialogue avec les clients** : nous montrons les progrès à chaque "
            "démonstration, ce qui rend le sujet visible, donc défendable.",
            "## Ce qui n'a pas marché",
            "Notre première tentative reposait sur une longue liste de contrôle à cocher avant "
            "chaque livraison. Trop lourde, elle a vite été ignorée. Nous l'avons remplacée "
            "par trois questions courtes, posées en revue de code, qui suffisent à attraper "
            "l'essentiel.",
            "## Ce que nous ferions autrement",
            "Nous commencerions plus petit : un seul écran, une seule règle, et une mesure "
            "simple pour voir si la situation s'améliore. Le reste suit naturellement une "
            "fois que l'équipe a constaté le bénéfice.",
        )),
    ),
)

CLOSING = (
    "Cet article fait partie d'une série de démonstration, publiée pour remplir le blog "
    "pendant le développement du site Weeb. Son contenu est volontairement générique : il "
    "sert à vérifier la mise en forme du texte, l'extrait affiché sur les cartes et la "
    "pagination de la liste, pas à informer."
)


def demo_articles():
    """Les quadruplets (titre, contenu, photo, slug de catégorie), un par sujet et par angle."""
    return [
        (title.format(topic=topic), f"{body.format(topic=topic)}\n\n{CLOSING}", photo, category)
        for title, body in ANGLES
        for topic, photo, category in TOPICS
    ]
