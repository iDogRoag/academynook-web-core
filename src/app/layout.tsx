import "../index.css";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata = {
  title: 'AcademyNook',
  description: 'Master AI Developer Scope',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
          <TooltipProvider>
            {children}
          </TooltipProvider>
      </body>
    </html>
  )
}
