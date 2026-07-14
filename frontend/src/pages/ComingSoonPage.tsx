interface Props {
  title: string;
  description: string;
  icon: string;
}

export default function ComingSoonPage({ title, description, icon }: Props) {
  return (
    <div className="coming-soon">
      <div className="coming-soon__icon">{icon}</div>
      <div className="coming-soon__title">{title}</div>
      <div className="coming-soon__desc">{description}</div>
      <div className="coming-soon__badge">Coming Soon</div>
    </div>
  );
}
