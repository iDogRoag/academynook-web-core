import { Star } from "lucide-react";

const testimonials = [
  {
    name: "Sarah M.",
    role: "Parent of 2",
    text: "AcademyNook made it so easy to find a math tutor for my kids. Splitting the cost with other parents in our group was a game-changer!",
    rating: 5,
  },
  {
    name: "David K.",
    role: "Tutor, 5 years",
    text: "The platform handles all the scheduling and payments so I can focus on what I do best — teaching. My student base has tripled!",
    rating: 5,
  },
  {
    name: "Amina R.",
    role: "Parent & Group Leader",
    text: "Being able to form a study group with parents from my neighborhood and hire a tutor together has been incredible for our kids' grades.",
    rating: 5,
  },
];

const TestimonialsSection = () => (
  <section className="py-20 bg-secondary/50">
    <div className="container">
      <div className="text-center mb-16">
        <p className="text-sm font-semibold text-primary uppercase tracking-wider mb-2">Testimonials</p>
        <h2 className="text-3xl md:text-4xl font-serif text-foreground">Loved by Families</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {testimonials.map((t, i) => (
          <div key={i} className="bg-card border rounded-2xl p-6 space-y-4">
            <div className="flex gap-1">
              {Array.from({ length: t.rating }).map((_, j) => (
                <Star key={j} className="h-4 w-4 fill-accent text-accent" />
              ))}
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">"{t.text}"</p>
            <div>
              <p className="font-semibold text-sm">{t.name}</p>
              <p className="text-xs text-muted-foreground">{t.role}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default TestimonialsSection;
