// What a project is, from the names at its top and the languages it is written in. The first tag decides its room's main piece, the second a small model.
const SIGNS = {
  robot: /^(urdf|package\.xml|robot.*|colcon.*|worlds|webots.*)$|robot|gym/i,
  game: /\.(uproject|gd|p8|unity)$|^(project\.godot|ProjectSettings|sprites|levels)$/i,
  phone: /\.(xcodeproj|xcworkspace)$|^(Podfile|android|ios|pubspec\.yaml)$/i,
  video: /\.(mp4|mov|webm)$|^(footage|remotion\.config\..*)$/i,
};
// These say less than the languages do, so they come after them.
const HINTS = {
  data: /\.(csv|parquet|db|sqlite|mcap|hdf5|ipynb)$|^(data|datasets?|checkpoints)$/i,
  docker: /\.tf$|^(Dockerfile|(docker-)?compose\.ya?ml|k8s|helm)$/i,
  rust: /^Cargo\.toml$/i,
  go: /^go\.mod$/i,
  java: /^(pom\.xml|build\.gradle(\.kts)?)$/i,
  ruby: /^Gemfile$|\.gemspec$/i,
  cpp: /^CMakeLists\.txt$|\.(cpp|cc|hpp)$/i,
  python: /\.py$|^(pyproject\.toml|requirements.*\.txt)$/i,
  web: /^(package\.json|index\.html)$/i,
};
// Languages by the names GitHub gives them.
const LANGUAGES = {
  Rust: 'rust', Go: 'go', Java: 'java', Kotlin: 'java', Scala: 'java', Ruby: 'ruby', C: 'cpp', 'C++': 'cpp', Python: 'python', GDScript: 'game', Lua: 'game',
  Swift: 'phone', Dart: 'phone', 'Objective-C': 'phone', 'Jupyter Notebook': 'data', R: 'data', Julia: 'data', HCL: 'docker',
  JavaScript: 'web', TypeScript: 'web', HTML: 'web', CSS: 'web', SCSS: 'web', Vue: 'web', Svelte: 'web', PHP: 'web',
};
const SHARE = 0.1; // a language counts from this part of a project

// `languages` maps names to sizes, as GitHub does. Without it, the names have to do.
export function tagsFor(names, languages = {}) {
  const found = signs => Object.keys(signs).filter(tag => names.some(name => signs[tag].test(name)));
  const sizes = {};
  for (const [name, size] of Object.entries(languages)) if (LANGUAGES[name]) sizes[LANGUAGES[name]] = (sizes[LANGUAGES[name]] ?? 0) + size;
  const all = Object.values(sizes).reduce((a, b) => a + b, 0);
  const written = Object.keys(sizes).filter(tag => sizes[tag] >= all * SHARE).sort((a, b) => sizes[b] - sizes[a]);
  return [...new Set([...found(SIGNS), ...written, ...found(HINTS)])];
}

const ENDINGS = {
  rs: 'Rust', go: 'Go', java: 'Java', kt: 'Kotlin', scala: 'Scala', rb: 'Ruby', c: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', py: 'Python', gd: 'GDScript', lua: 'Lua', swift: 'Swift', dart: 'Dart', m: 'Objective-C',
  ipynb: 'Jupyter Notebook', r: 'R', jl: 'Julia', tf: 'HCL', js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', html: 'HTML', css: 'CSS', scss: 'SCSS', vue: 'Vue', svelte: 'Svelte', php: 'PHP',
};
// The language a file is written in, by its ending.
export const languageOf = file => ENDINGS[file.match(/\.(\w+)$/)?.[1].toLowerCase()];
