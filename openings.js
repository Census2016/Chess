window.CHESS_OPENINGS = [
  {
    id: "vienna-gambit",
    name: "Vienna Gambit",
    side: "white",
    eco: "C29",
    summary: "Aggressive 1.e4 opening aiming for rapid f4 central break and kingside pressure.",
    lines: [
      {
        name: "Gambit Accepted (3...exf4 4.e5)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Seize central space and open diagonals for the queen and bishop." },
          { san: "e5", from: "e7", to: "e5", note: "Black mirrors the center." },
          { san: "Nc3", from: "b1", to: "c3", note: "Develop the knight to control d5 and guard e4 before pushing f4." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black develops and attacks e4." },
          { san: "f4", from: "f2", to: "f4", note: "The Vienna Gambit! Challenge Black's center immediately." },
          { san: "exf4", from: "e5", to: "f4", note: "Black accepts the gambit pawn." },
          { san: "e5", from: "e4", to: "e5", note: "Drive Black's knight away from f6 to gain a big tempo and space advantage." },
          { san: "Qe7", from: "d8", to: "e7", note: "Black pins the e5 pawn to the king." },
          { san: "Qe2", from: "d1", to: "e2", note: "Unpin the e5 pawn and force the f6 knight to retreat." },
          { san: "Ng8", from: "f6", to: "g8", note: "Black's knight is forced all the way back home." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop smoothly and prepare d4 to recapture on f4 with a crushing lead." }
        ]
      },
      {
        name: "Main Line Counterattack (3...d5)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Claim the center." },
          { san: "e5", from: "e7", to: "e5", note: "Black responds symmetrically." },
          { san: "Nc3", from: "b1", to: "c3", note: "Reinforce e4 and prepare f4." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black develops actively." },
          { san: "f4", from: "f2", to: "f4", note: "Offer the f4 pawn to open the f-file." },
          { san: "d5", from: "d7", to: "d5", note: "Black strikes back in the center—the strongest theoretical reply." },
          { san: "fxe5", from: "f4", to: "e5", note: "Capture the e5 pawn and open the f-file for your rook." },
          { san: "Nxe4", from: "f6", to: "e4", note: "Black centralizes the knight." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop the kingside knight and guard against Qh4+ checks." },
          { san: "Bc5", from: "f8", to: "c5", note: "Black targets f2." },
          { san: "d4", from: "d2", to: "d4", note: "Block the bishop's diagonal while claiming a strong pawn center." }
        ]
      },
      {
        name: "Max Lange Defense (2...Nc6 3.f4)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Open with the king's pawn." },
          { san: "e5", from: "e7", to: "e5", note: "Black matches in the center." },
          { san: "Nc3", from: "b1", to: "c3", note: "Vienna Game setup." },
          { san: "Nc6", from: "b8", to: "c6", note: "Black defends e5 symmetrically." },
          { san: "f4", from: "f2", to: "f4", note: "Launch the Vienna Gambit with your queenside knight already out." },
          { san: "exf4", from: "e5", to: "f4", note: "Black accepts the pawn." },
          { san: "Nf3", from: "g1", to: "f3", note: "Prevent Qh4+ and prepare d4 with an open f-file attack." }
        ]
      },
      {
        name: "Gambit Declined (3...d6)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Take central space." },
          { san: "e5", from: "e7", to: "e5", note: "Symmetric reply." },
          { san: "Nc3", from: "b1", to: "c3", note: "Prepare f4." },
          { san: "Nf6", from: "g8", to: "f6", note: "Develops knight." },
          { san: "f4", from: "f2", to: "f4", note: "Challenge e5." },
          { san: "d6", from: "d7", to: "d6", note: "Black declines solidly by defending e5." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop naturally; you will soon castle kingside with an open f-file." },
          { san: "Nc6", from: "b8", to: "c6", note: "Black develops." },
          { san: "Bb5", from: "f1", to: "b5", note: "Pin the c6 knight to pressure Black's center." }
        ]
      }
    ]
  },
  {
    id: "scotch-game",
    name: "Scotch Game",
    side: "white",
    eco: "C45",
    summary: "Direct central opening where White breaks early with 3.d4 to open lines for all pieces.",
    lines: [
      {
        name: "Classical Variation (4...Bc5)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Control the center." },
          { san: "e5", from: "e7", to: "e5", note: "Black mirrors." },
          { san: "Nf3", from: "g1", to: "f3", note: "Attack e5 and prepare kingside castling." },
          { san: "Nc6", from: "b8", to: "c6", note: "Defend e5." },
          { san: "d4", from: "d2", to: "d4", note: "The Scotch Game! Immediately open the center." },
          { san: "exd4", from: "e5", to: "d4", note: "Black captures to avoid losing the e5 pawn." },
          { san: "Nxd4", from: "f3", to: "d4", note: "Recapture with the knight into a strong central outpost." },
          { san: "Bc5", from: "f8", to: "c5", note: "Black develops actively and attacks the d4 knight." },
          { san: "Be3", from: "c1", to: "e3", note: "Reinforce d4 while developing a bishop." },
          { san: "Qf6", from: "d8", to: "f6", note: "Black adds pressure to d4." },
          { san: "c3", from: "c2", to: "c3", note: "Anchor the d4 knight solidly and blunt Black's bishop." }
        ]
      },
      {
        name: "Schmidt Variation (4...Nf6)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Claim center." },
          { san: "e5", from: "e7", to: "e5", note: "Symmetric response." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop knight." },
          { san: "Nc6", from: "b8", to: "c6", note: "Defend e5." },
          { san: "d4", from: "d2", to: "d4", note: "Break open the center." },
          { san: "exd4", from: "e5", to: "d4", note: "Black exchanges pawns." },
          { san: "Nxd4", from: "f3", to: "d4", note: "Centralize the knight." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black counterattacks e4." },
          { san: "Nxc6", from: "d4", to: "c6", note: "Trade knights to damage Black's queenside pawn structure." },
          { san: "bxc6", from: "b7", to: "c6", note: "Black captures toward the center." },
          { san: "e5", from: "e4", to: "e5", note: "Gain space and force Black's knight to move." }
        ]
      }
    ]
  },
  {
    id: "bishops-opening",
    name: "Bishop's Opening",
    side: "white",
    eco: "C23",
    summary: "Flexible 2.Bc4 setup targeting f7 early while keeping the f-pawn free to advance.",
    lines: [
      {
        name: "Berlin Defense (2...Nf6 3.d3)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Open central lines." },
          { san: "e5", from: "e7", to: "e5", note: "Black matches." },
          { san: "Bc4", from: "f1", to: "c4", note: "Aim directly at Black's vulnerable f7 square without blocking your f-pawn." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black counterattacks e4." },
          { san: "d3", from: "d2", to: "d3", note: "Solidly defend e4 and open the diagonal for your dark-squared bishop." },
          { san: "Nc6", from: "b8", to: "c6", note: "Black develops naturally." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop the knight and prepare O-O or Ng5 pressure." }
        ]
      },
      {
        name: "Urusov Gambit (2...Nf6 3.d4)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Claim center." },
          { san: "e5", from: "e7", to: "e5", note: "Symmetric response." },
          { san: "Bc4", from: "f1", to: "c4", note: "Bishop's Opening." },
          { san: "Nf6", from: "g8", to: "f6", note: "Attack e4." },
          { san: "d4", from: "d2", to: "d4", note: "Offer the e4 pawn for rapid open-file development." },
          { san: "exd4", from: "e5", to: "d4", note: "Black captures." },
          { san: "Nf3", from: "g1", to: "f3", note: "Attack d4 and prepare to castle quickly." }
        ]
      }
    ]
  },
  {
    id: "italian-game",
    name: "Italian Game",
    side: "white",
    eco: "C50",
    summary: "Classic harmonious development targeting f7 and building a strong pawn center.",
    lines: [
      {
        name: "Giuoco Piano (3...Bc5 4.c3)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "Control the center." },
          { san: "e5", from: "e7", to: "e5", note: "Black mirrors." },
          { san: "Nf3", from: "g1", to: "f3", note: "Develop and attack e5." },
          { san: "Nc6", from: "b8", to: "c6", note: "Defend e5." },
          { san: "Bc4", from: "f1", to: "c4", note: "Place the bishop on an active diagonal eyeing f7." },
          { san: "Bc5", from: "f8", to: "c5", note: "Black develops symmetrically." },
          { san: "c3", from: "c2", to: "c3", note: "Prepare d4 to build an ideal two-pawn center." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black attacks e4." },
          { san: "d4", from: "d2", to: "d4", note: "Strike the center with tempo against Black's c5 bishop." }
        ]
      }
    ]
  },
  {
    id: "queens-gambit",
    name: "Queen's Gambit",
    side: "white",
    eco: "D06",
    summary: "Positional 1.d4 powerhouse offering the c4 pawn to deflect Black's central d5 pawn.",
    lines: [
      {
        name: "Queen's Gambit Declined (2...e6)",
        moves: [
          { san: "d4", from: "d2", to: "d4", note: "Claim central space with the queen's pawn." },
          { san: "d5", from: "d7", to: "d5", note: "Black anchors the center." },
          { san: "c4", from: "c2", to: "c4", note: "Challenge Black's d5 pawn from the flank." },
          { san: "e6", from: "e7", to: "e6", note: "Black reinforces d5 solidly." },
          { san: "Nc3", from: "b1", to: "c3", note: "Increase pressure on d5 and control e4." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black develops and defends d5." },
          { san: "Bg5", from: "c1", to: "g5", note: "Pin the f6 knight to undermine Black's defense of d5." }
        ]
      }
    ]
  },
  {
    id: "london-system",
    name: "London System",
    side: "white",
    eco: "D02",
    summary: "Rock-solid universal setup with Bf4 and an e3-d4-c3 pawn pyramid.",
    lines: [
      {
        name: "Main Pyramid Setup",
        moves: [
          { san: "d4", from: "d2", to: "d4", note: "Stake out central space." },
          { san: "d5", from: "d7", to: "d5", note: "Black mirrors." },
          { san: "Bf4", from: "c1", to: "f4", note: "Develop the dark-squared bishop outside the pawn chain before playing e3." },
          { san: "Nf6", from: "g8", to: "f6", note: "Black develops." },
          { san: "e3", from: "e2", to: "e3", note: "Support d4 and open the diagonal for your light-squared bishop." },
          { san: "c5", from: "c7", to: "c5", note: "Black challenges d4." },
          { san: "c3", from: "c2", to: "c3", note: "Complete the resilient London pawn pyramid." }
        ]
      }
    ]
  },
  {
    id: "caro-kann",
    name: "Caro-Kann Defense",
    side: "black",
    eco: "B12",
    summary: "Ultra-solid response to 1.e4 preparing ...d5 with strong pawn structure and active light-squared bishop.",
    lines: [
      {
        name: "Classical Variation (3.Nc3 dxe4)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "White opens with the king's pawn." },
          { san: "c6", from: "c7", to: "c6", note: "Support a immediate ...d5 push without blocking your light-squared bishop." },
          { san: "d4", from: "d2", to: "d4", note: "White builds a full pawn center." },
          { san: "d5", from: "d7", to: "d5", note: "Strike White's center immediately." },
          { san: "Nc3", from: "b1", to: "c3", note: "White defends e4." },
          { san: "dxe4", from: "d5", to: "e4", note: "Release central tension to open the diagonal for your c8 bishop." },
          { san: "Nxe4", from: "c3", to: "e4", note: "White recaptures centrally." },
          { san: "Bf5", from: "c8", to: "f5", note: "Develop the bishop outside the pawn chain with tempo on White's knight!" },
          { san: "Ng3", from: "e4", to: "g3", note: "White attacks your bishop." },
          { san: "Bg6", from: "f5", to: "g6", note: "Tuck the bishop safely onto the h7-b1 diagonal before playing ...e6." }
        ]
      },
      {
        name: "Advance Variation (3.e5 Bf5)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "White opens e4." },
          { san: "c6", from: "c7", to: "c6", note: "Prepare ...d5." },
          { san: "d4", from: "d2", to: "d4", note: "White takes center." },
          { san: "d5", from: "d7", to: "d5", note: "Challenge e4." },
          { san: "e5", from: "e4", to: "e5", note: "White gains space and locks the center." },
          { san: "Bf5", from: "c8", to: "f5", note: "Immediately get your light-squared bishop outside before playing ...e6!" },
          { san: "Nf3", from: "g1", to: "f3", note: "White develops." },
          { san: "e6", from: "e7", to: "e6", note: "Solidify your pawn chain and prepare ...c5 to undermine White's d4 pawn." }
        ]
      }
    ]
  },
  {
    id: "sicilian-defense",
    name: "Sicilian Defense",
    side: "black",
    eco: "B20",
    summary: "Sharp, asymmetrical counterattacking defense against 1.e4 fighting for d4 from the flank.",
    lines: [
      {
        name: "Open Sicilian: Najdorf Setup (5...a6)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "White opens with e4." },
          { san: "c5", from: "c7", to: "c5", note: "Fight for the d4 square asymmetrically—trading a flank pawn for White's center pawn later." },
          { san: "Nf3", from: "g1", to: "f3", note: "White prepares d4." },
          { san: "d6", from: "d7", to: "d6", note: "Control e5 and prepare ...Nf6." },
          { san: "d4", from: "d2", to: "d4", note: "White opens the center." },
          { san: "cxd4", from: "c5", to: "d4", note: "Trade your c-pawn for White's central d-pawn to gain a half-open c-file." },
          { san: "Nxd4", from: "f3", to: "d4", note: "White recaptures." },
          { san: "Nf6", from: "g8", to: "f6", note: "Develop with tempo by attacking White's e4 pawn." },
          { san: "Nc3", from: "b1", to: "c3", note: "White defends e4." },
          { san: "a6", from: "a7", to: "a6", note: "The Najdorf! Prevent pieces from using b5 and prepare queenside expansion with ...b5." }
        ]
      },
      {
        name: "Alapin Anti-Sicilian (2.c3 d5)",
        moves: [
          { san: "e4", from: "e2", to: "e4", note: "White opens e4." },
          { san: "c5", from: "c7", to: "c5", note: "Sicilian Defense." },
          { san: "c3", from: "c2", to: "c3", note: "White prepares d4 with pawn support." },
          { san: "d5", from: "d7", to: "d5", note: "Strike the center immediately before White can play d4!" },
          { san: "exd5", from: "e4", to: "d5", note: "White captures." },
          { san: "Qxd5", from: "d8", to: "d5", note: "Recapture with the queen—White cannot easily attack it because c3 blocks their b1 knight." }
        ]
      }
    ]
  }
];
