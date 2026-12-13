import type { Board, Chapter, ClassLevel, ExamId, SubjectId } from '@/data/types'

/**
 * Syllabus seed. NCERT (rationalised) chapter lists for JEE and NEET; CET chapters come
 * from the Maharashtra Board lists in ./syllabus-msb.ts.
 * Row: [chapter name, weightage in expected marks out of 100, topics]
 */
type Row = [string, number, string[]]

const P11: Row[] = [
  ['Units and Measurements', 3, ['SI units and prefixes', 'Significant figures', 'Dimensional analysis', 'Errors in measurement']],
  ['Motion in a Straight Line', 3, ['Displacement and velocity', 'Acceleration', 'Equations of motion', 'Motion graphs']],
  ['Motion in a Plane', 4, ['Vectors and resolution', 'Projectile motion', 'Uniform circular motion', 'Relative velocity']],
  ['Laws of Motion', 4, ["Newton's laws", 'Friction', 'Free-body diagrams', 'Circular motion dynamics']],
  ['Work, Energy and Power', 4, ['Work-energy theorem', 'Potential energy', 'Conservation of energy', 'Collisions']],
  ['System of Particles and Rotational Motion', 5, ['Centre of mass', 'Torque and angular momentum', 'Moment of inertia', 'Rolling motion']],
  ['Gravitation', 4, ["Kepler's laws", 'Gravitational potential', 'Escape velocity', 'Satellites']],
  ['Mechanical Properties of Solids', 2, ['Stress and strain', "Hooke's law and moduli", 'Elastic energy']],
  ['Mechanical Properties of Fluids', 3, ['Pressure and Pascal\'s law', "Bernoulli's principle", 'Viscosity', 'Surface tension']],
  ['Thermal Properties of Matter', 3, ['Thermal expansion', 'Calorimetry', 'Heat transfer']],
  ['Thermodynamics', 4, ['First law of thermodynamics', 'Thermodynamic processes', 'Heat engines', 'Second law']],
  ['Kinetic Theory', 2, ['Ideal gas equation', 'Kinetic interpretation of temperature', 'Degrees of freedom']],
  ['Oscillations', 3, ['Simple harmonic motion', 'Spring-mass system', 'Simple pendulum', 'Energy in SHM']],
  ['Waves', 3, ['Wave equation', 'Speed of waves', 'Standing waves', 'Beats and Doppler effect']],
]

const P12: Row[] = [
  ['Electric Charges and Fields', 4, ["Coulomb's law", 'Electric field', 'Electric dipole', "Gauss's law"]],
  ['Electrostatic Potential and Capacitance', 4, ['Electric potential', 'Equipotential surfaces', 'Capacitors', 'Dielectrics']],
  ['Current Electricity', 5, ["Ohm's law and resistivity", "Kirchhoff's laws", 'Wheatstone bridge', 'Cells, EMF and internal resistance', 'Potentiometer and meter bridge']],
  ['Moving Charges and Magnetism', 4, ['Biot-Savart law', "Ampere's circuital law", 'Force on a moving charge', 'Moving coil galvanometer']],
  ['Magnetism and Matter', 2, ['Bar magnet', 'Magnetic properties of materials', "Earth's magnetism"]],
  ['Electromagnetic Induction', 4, ["Faraday's law", "Lenz's law", 'Motional EMF', 'Self and mutual inductance']],
  ['Alternating Current', 3, ['AC voltage and phasors', 'LCR circuit and resonance', 'Power factor', 'Transformers']],
  ['Electromagnetic Waves', 2, ['Displacement current', 'Electromagnetic spectrum']],
  ['Ray Optics and Optical Instruments', 5, ['Reflection by spherical mirrors', 'Refraction and lenses', 'Prism', 'Optical instruments']],
  ['Wave Optics', 3, ["Huygens' principle", "Young's double slit experiment", 'Diffraction', 'Polarisation']],
  ['Dual Nature of Radiation and Matter', 3, ['Photoelectric effect', 'Einstein\'s equation', 'de Broglie wavelength']],
  ['Atoms', 2, ["Rutherford's model", "Bohr's model", 'Hydrogen spectrum']],
  ['Nuclei', 2, ['Nuclear binding energy', 'Radioactivity', 'Fission and fusion']],
  ['Semiconductor Electronics', 3, ['Energy bands', 'p-n junction diode', 'Rectifiers', 'Logic gates']],
]

const C11: Row[] = [
  ['Some Basic Concepts of Chemistry', 4, ['Mole concept', 'Stoichiometry', 'Concentration terms', 'Limiting reagent']],
  ['Structure of Atom', 5, ['Bohr model', 'Quantum numbers', 'Electronic configuration', 'Dual nature of electron']],
  ['Classification of Elements and Periodicity in Properties', 4, ['Modern periodic table', 'Atomic and ionic radii', 'Ionisation enthalpy', 'Electronegativity']],
  ['Chemical Bonding and Molecular Structure', 6, ['Ionic and covalent bonds', 'VSEPR theory', 'Hybridisation', 'Molecular orbital theory']],
  ['Thermodynamics', 5, ['First law and enthalpy', "Hess's law", 'Entropy', 'Gibbs energy']],
  ['Equilibrium', 6, ['Chemical Equilibrium', 'Le Chatelier\'s principle', 'Ionic equilibrium and pH', 'Buffer solutions', 'Solubility product']],
  ['Redox Reactions', 3, ['Oxidation number', 'Balancing redox reactions', 'Redox titrations']],
  ['Organic Chemistry: Some Basic Principles and Techniques', 6, ['IUPAC nomenclature', 'Isomerism', 'Electronic effects', 'Reaction intermediates']],
  ['Hydrocarbons', 5, ['Alkanes', 'Alkenes', 'Alkynes', 'Aromatic hydrocarbons']],
]

const C12: Row[] = [
  ['Solutions', 5, ["Raoult's law", 'Colligative properties', 'Abnormal molar mass']],
  ['Electrochemistry', 6, ['Electrochemical cells', 'Nernst equation', 'Conductance', 'Electrolysis']],
  ['Chemical Kinetics', 6, ['Rate law and order', 'Integrated rate equations', 'Half-life', 'Arrhenius equation']],
  ['The d- and f-Block Elements', 5, ['Properties of transition elements', 'Lanthanoids', 'Important compounds (KMnO4, K2Cr2O7)']],
  ['Coordination Compounds', 6, ['Werner theory and nomenclature', 'Isomerism in complexes', 'Crystal field theory']],
  ['Haloalkanes and Haloarenes', 5, ['SN1 and SN2 reactions', 'Elimination reactions', 'Haloarenes']],
  ['Alcohols, Phenols and Ethers', 5, ['Preparation of alcohols', 'Acidity of phenols', 'Reactions of ethers']],
  ['Aldehydes, Ketones and Carboxylic Acids', 6, ['Nucleophilic addition', 'Aldol and Cannizzaro reactions', 'Acidity of carboxylic acids']],
  ['Amines', 4, ['Basicity of amines', 'Diazonium salts', 'Preparation of amines']],
  ['Biomolecules', 4, ['Carbohydrates', 'Proteins', 'Nucleic acids', 'Vitamins']],
]

const M11: Row[] = [
  ['Sets', 2, ['Types of sets', 'Venn diagrams', 'Operations on sets']],
  ['Relations and Functions', 3, ['Cartesian product', 'Relations', 'Functions and graphs']],
  ['Trigonometric Functions', 5, ['Radian measure', 'Trigonometric identities', 'Trigonometric equations']],
  ['Complex Numbers and Quadratic Equations', 5, ['Algebra of complex numbers', 'Modulus and argument', 'Quadratic equations']],
  ['Linear Inequalities', 2, ['Solving linear inequalities', 'Graphical solution']],
  ['Permutations and Combinations', 4, ['Fundamental principle of counting', 'Permutations', 'Combinations']],
  ['Binomial Theorem', 3, ['Binomial expansion', 'General and middle terms']],
  ['Sequences and Series', 4, ['Arithmetic progression', 'Geometric progression', 'AM-GM inequality']],
  ['Straight Lines', 4, ['Slope of a line', 'Forms of the equation of a line', 'Distance of a point from a line']],
  ['Conic Sections', 5, ['Circles', 'Parabola', 'Ellipse', 'Hyperbola']],
  ['Introduction to Three Dimensional Geometry', 2, ['Coordinates in space', 'Distance and section formula']],
  ['Limits and Derivatives', 4, ['Limits', 'Standard limits', 'Derivatives from first principles']],
  ['Statistics', 3, ['Mean deviation', 'Variance and standard deviation']],
  ['Probability', 3, ['Sample space and events', 'Axiomatic probability']],
]

const M12: Row[] = [
  ['Relations and Functions', 3, ['Types of relations', 'Types of functions', 'Composition and inverse']],
  ['Inverse Trigonometric Functions', 2, ['Principal values', 'Properties of inverse trigonometric functions']],
  ['Matrices', 4, ['Types of matrices', 'Matrix operations', 'Transpose and symmetric matrices']],
  ['Determinants', 4, ['Properties of determinants', 'Adjoint and inverse', 'Solving linear equations']],
  ['Continuity and Differentiability', 5, ['Continuity', 'Chain rule', 'Implicit and logarithmic differentiation']],
  ['Application of Derivatives', 5, ['Rate of change', 'Increasing and decreasing functions', 'Maxima and minima']],
  ['Integrals', 6, ['Indefinite Integrals', 'Integration by substitution', 'Integration by parts', 'Definite Integrals']],
  ['Application of Integrals', 3, ['Area under curves', 'Area between two curves']],
  ['Differential Equations', 4, ['Order and degree', 'Variable separable', 'Linear differential equations']],
  ['Vector Algebra', 4, ['Types of vectors', 'Dot product', 'Cross product']],
  ['Three Dimensional Geometry', 4, ['Direction cosines', 'Equation of a line in space', 'Shortest distance between lines']],
  ['Linear Programming', 2, ['Formulating LPP', 'Graphical method']],
  ['Probability', 4, ['Conditional probability', "Bayes' theorem", 'Random variables and distributions']],
]

const B11: Row[] = [
  ['The Living World', 2, ['Diversity in the living world', 'Taxonomic categories']],
  ['Biological Classification', 3, ['Five kingdom classification', 'Monera and Protista', 'Fungi', 'Viruses and lichens']],
  ['Plant Kingdom', 3, ['Algae', 'Bryophytes and pteridophytes', 'Gymnosperms and angiosperms']],
  ['Animal Kingdom', 4, ['Basis of classification', 'Non-chordates', 'Chordates']],
  ['Morphology of Flowering Plants', 3, ['Root, stem and leaf', 'Inflorescence and flower', 'Fruit and seed']],
  ['Anatomy of Flowering Plants', 2, ['Tissues', 'Anatomy of dicot and monocot plants']],
  ['Structural Organisation in Animals', 2, ['Animal tissues', 'Frog: morphology and anatomy']],
  ['Cell: The Unit of Life', 3, ['Prokaryotic and eukaryotic cells', 'Cell organelles', 'Cell membrane']],
  ['Biomolecules', 3, ['Proteins and amino acids', 'Enzymes', 'Nucleic acids']],
  ['Cell Cycle and Cell Division', 3, ['Cell cycle', 'Mitosis', 'Meiosis']],
  ['Photosynthesis in Higher Plants', 3, ['Light reaction', 'Calvin cycle', 'C4 pathway and photorespiration']],
  ['Respiration in Plants', 2, ['Glycolysis', 'Krebs cycle', 'Electron transport chain']],
  ['Plant Growth and Development', 2, ['Growth phases', 'Plant growth regulators']],
  ['Breathing and Exchange of Gases', 2, ['Respiratory organs', 'Mechanism of breathing', 'Transport of gases']],
  ['Body Fluids and Circulation', 3, ['Blood and lymph', 'Human heart', 'Cardiac cycle and ECG']],
  ['Excretory Products and their Elimination', 2, ['Human excretory system', 'Urine formation', 'Regulation of kidney function']],
  ['Locomotion and Movement', 2, ['Muscle contraction', 'Skeletal system', 'Joints and disorders']],
  ['Neural Control and Coordination', 3, ['Neuron and nerve impulse', 'Central nervous system', 'Reflex action']],
  ['Chemical Coordination and Integration', 3, ['Endocrine glands', 'Hormones and their action']],
]

const B12: Row[] = [
  ['Sexual Reproduction in Flowering Plants', 4, ['Flower structure', 'Pollination', 'Double fertilisation', 'Seed and fruit formation']],
  ['Human Reproduction', 4, ['Male and female reproductive systems', 'Gametogenesis', 'Menstrual cycle', 'Fertilisation and implantation']],
  ['Reproductive Health', 2, ['Contraception', 'Sexually transmitted infections', 'Assisted reproductive technologies']],
  ['Principles of Inheritance and Variation', 5, ["Mendel's laws", 'Chromosomal theory', 'Sex determination', 'Genetic disorders']],
  ['Molecular Basis of Inheritance', 5, ['DNA structure and replication', 'Transcription', 'Translation and genetic code', 'Lac operon']],
  ['Evolution', 3, ['Origin of life', 'Evidence for evolution', 'Natural selection', 'Hardy-Weinberg principle']],
  ['Human Health and Disease', 3, ['Common diseases', 'Immunity', 'AIDS and cancer']],
  ['Microbes in Human Welfare', 2, ['Microbes in household products', 'Microbes in industry and sewage treatment']],
  ['Biotechnology: Principles and Processes', 3, ['Restriction enzymes', 'Cloning vectors', 'PCR and gel electrophoresis']],
  ['Biotechnology and its Applications', 2, ['Applications in agriculture', 'Applications in medicine']],
  ['Organisms and Populations', 3, ['Population attributes', 'Population growth', 'Population interactions']],
  ['Ecosystem', 2, ['Productivity and decomposition', 'Energy flow', 'Ecological pyramids']],
  ['Biodiversity and Conservation', 2, ['Patterns of biodiversity', 'Loss of biodiversity', 'Conservation']],
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const PREFIX: Record<SubjectId, string> = { physics: 'phy', chemistry: 'che', maths: 'mat', biology: 'bio' }

export function buildChapters(rows: Row[], subject: SubjectId, classLevel: ClassLevel, board: Board, exams: ExamId[], idPrefix = ''): Chapter[] {
  return rows.map(([name, weightage, topics], i) => {
    const id = `${idPrefix}${PREFIX[subject]}-${classLevel}-${slug(name)}`
    const tw = Number((weightage / topics.length).toFixed(1))
    return {
      id,
      subject,
      classLevel,
      name,
      order: i + 1,
      weightage,
      board,
      exams,
      starter: classLevel === 11 && i === 0,
      topics: topics.map((t) => ({ id: `${id}--${slug(t)}`, chapterId: id, name: t, weightage: tw })),
    }
  })
}

export const NCERT_CHAPTERS: Chapter[] = [
  ...buildChapters(P11, 'physics', 11, 'NCERT', ['JEE', 'NEET']),
  ...buildChapters(P12, 'physics', 12, 'NCERT', ['JEE', 'NEET']),
  ...buildChapters(C11, 'chemistry', 11, 'NCERT', ['JEE', 'NEET']),
  ...buildChapters(C12, 'chemistry', 12, 'NCERT', ['JEE', 'NEET']),
  ...buildChapters(M11, 'maths', 11, 'NCERT', ['JEE']),
  ...buildChapters(M12, 'maths', 12, 'NCERT', ['JEE']),
  ...buildChapters(B11, 'biology', 11, 'NCERT', ['NEET']),
  ...buildChapters(B12, 'biology', 12, 'NCERT', ['NEET']),
]

/** Stable IDs used across seeds and the demo. */
export const IDS = {
  currentElectricity: 'phy-12-current-electricity',
  kirchhoff: "phy-12-current-electricity--kirchhoffs-laws",
  wheatstone: 'phy-12-current-electricity--wheatstone-bridge',
  ohm: 'phy-12-current-electricity--ohms-law-and-resistivity',
  emf: 'phy-12-current-electricity--cells-emf-and-internal-resistance',
  potentiometer: 'phy-12-current-electricity--potentiometer-and-meter-bridge',
  equilibrium: 'che-11-equilibrium',
  chemEq: 'che-11-equilibrium--chemical-equilibrium',
  integrals: 'mat-12-integrals',
  definite: 'mat-12-integrals--definite-integrals',
}
