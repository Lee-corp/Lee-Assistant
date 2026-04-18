import { Icons } from './Icons';
import { Button } from './Button';

interface BackButtonProps {
  onClick: () => void;
  className?: string;
  title?: string;
  close?: boolean;
}

export const BackButton = ({ onClick, className = '', title, close = false }: BackButtonProps) => {
  const icon = close ? <Icons.Clear className="w-4 h-4" /> : <Icons.ChevronLeft className="w-4 h-4 ml-[-2px]" />;
  const defaultTitle = close ? "Close" : "Go Back";

  return (
    <Button
      variant="secondary"
      onClick={onClick}
      title={title || defaultTitle}
      className={className}
      icon={icon}
    />
  );
};
