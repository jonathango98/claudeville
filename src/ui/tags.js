// What a project is, from the names in its folder. The first match decides its room's centerpiece.
const SIGNS = {
  robot: /^(urdf|package\.xml|robot.*|colcon.*|worlds|webots.*)$|robot|gym/i,
  game: /\.(uproject|gd|p8|unity)$|^(project\.godot|ProjectSettings|sprites|levels)$/i,
  rust: /^Cargo\.toml$/i,
  phone: /\.(xcodeproj|xcworkspace)$|^(Podfile|android|ios|pubspec\.yaml|build\.gradle(\.kts)?)$/i,
  video: /\.(mp4|mov|webm)$|^(footage|remotion\.config\..*)$/i,
  data: /\.(csv|parquet|db|sqlite|mcap|hdf5|ipynb)$|^(data|datasets?|checkpoints)$/i,
  docker: /\.tf$|^(Dockerfile|(docker-)?compose\.ya?ml|k8s|helm)$/i,
  python: /\.py$|^(pyproject\.toml|requirements.*\.txt)$/i,
  web: /^(package\.json|index\.html)$/i,
};
export function tagsFor(names) {
  return Object.keys(SIGNS).filter(tag => names.some(name => SIGNS[tag].test(name)));
}
