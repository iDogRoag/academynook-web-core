import { Search, Users, CalendarCheck, GraduationCap } from "lucide-react";

const steps = [
  {
    icon: Search,
    title: "Find a Tutor",
    description: "Search by subject, location, and budget. View verified profiles with real reviews.",
  },
  {
    icon: Users,
    title: "Form a Group",
    description: "Connect with other parents to create study groups of up to 5 students and share costs.",
  },
  {
    icon: CalendarCheck,
    title: "Book Sessions",
    description: "Schedule in-person sessions that fit everyone's calendar. Payments split automatically.",
  },
  {
    icon: GraduationCap,
    title: "Watch Them Grow",
    description: "Track attendance, receive session notes, and see your child's progress over time.",
  },
];

const HowItWorks = () => (
  <section id="how-it-works" className="py-20 bg-secondary/50">
    <div className="container">
      <div className="text-center mb-16">
        <p className="text-sm font-semibold text-primary uppercase tracking-wider mb-2">How It Works</p>
        <h2 className="text-3xl md:text-4xl font-serif text-foreground">Four Simple Steps</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        {steps.map((step, i) => (
          <div key={i} className="relative text-center space-y-4">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
              <step.icon className="h-7 w-7 text-primary" />
            </div>
            <div className="absolute top-8 left-[60%] right-0 h-px bg-border hidden md:block last:hidden" />
            <h3 className="text-lg font-semibold font-serif">{step.title}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{step.description}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default HowItWorks;
