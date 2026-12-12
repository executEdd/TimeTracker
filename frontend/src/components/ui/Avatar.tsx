// La foto de alguien o, si no tiene, sus iniciales.
import { cx } from './cx';

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

interface Props {
  name: string;
  image: string | null | undefined;
  className?: string;
}

export default function Avatar({ name, image, className }: Props) {
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center overflow-hidden rounded-full bg-raised font-medium text-ink-2',
        className,
      )}
    >
      {image ? <img src={image} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}
