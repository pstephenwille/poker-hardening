interface BannerProps {
  html: string;
}

export function Banner({ html }: BannerProps) {
  return <div className="banner" dangerouslySetInnerHTML={{ __html: html }} />;
}
