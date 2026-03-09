import { Shield, CreditCard, MessageCircle, Calendar, Star, Users } from "lucide-react";

const features = [
  {
    icon: Shield,
    title: "Verified Tutors",
    description: "Every tutor undergoes background checks and document verification before being approved.",
  },
  {
    icon: Users,
    title: "Group Sessions",
    description: "Split costs with other parents. Groups of up to 5 students for focused, affordable learning.",
  },
  {
    icon: CreditCard,
    title: "Secure Payments",
    description: "Stripe-powered escrow payments ensure you only pay for completed sessions.",
  },
  {
    icon: MessageCircle,
    title: "In-App Messaging",
    description: "Encrypted communication keeps all conversations safe and on-platform.",
  },
  {
    icon: Calendar,
    title: "Smart Scheduling",
    description: "Shared calendars, automatic reminders, and easy rescheduling for everyone.",
  },
  {
    icon: Star,
    title: "Ratings & Reviews",
    description: "Transparent reviews and tutor badges help you make confident decisions.",
  },
];

const FeaturesSection = () => (
  <section className="py-20">
    <div className="container">
      <div className="text-center mb-16">
        <p className="text-sm font-semibold text-primary uppercase tracking-wider mb-2">Features</p>
        <h2 className="text-3xl md:text-4xl font-serif text-foreground">Everything You Need</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {features.map((f, i) => (
          <div
            key={i}
            className="group bg-card border rounded-2xl p-6 space-y-4 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1"
          >
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
              <f.icon className="h-6 w-6 text-primary" />
            </div>
            <h3 className="text-lg font-semibold font-serif">{f.title}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{f.description}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default FeaturesSection;
