import {
  Armchair,
  Award,
  Baby,
  Banknote,
  Bike,
  BookOpen,
  Briefcase,
  Bus,
  Cake,
  Camera,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  CreditCard,
  Dog,
  Droplets,
  Dumbbell,
  Flame,
  Flower2,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Hammer,
  Headphones,
  Heart,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  Laptop,
  Leaf,
  Lightbulb,
  MapPin,
  Music,
  Palette,
  PawPrint,
  Phone,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Repeat,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Sun,
  Tag,
  Ticket,
  Train,
  TrendingUp,
  Tv,
  Umbrella,
  Utensils,
  Wallet,
  Wifi,
  Wine,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

export interface CategoryIconOption {
  id: string;
  label: string;
  group:
    | "Casa"
    | "Alimentação"
    | "Mobilidade"
    | "Saúde & Cuidado"
    | "Lazer & Cultura"
    | "Compras & Estilo"
    | "Trabalho & Finanças";
  icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  // Casa & Contas
  { id: "home", label: "Casa", group: "Casa", icon: Home },
  { id: "armchair", label: "Móveis", group: "Casa", icon: Armchair },
  { id: "zap", label: "Energia", group: "Casa", icon: Zap },
  { id: "droplets", label: "Água", group: "Casa", icon: Droplets },
  { id: "flame", label: "Gás", group: "Casa", icon: Flame },
  { id: "wifi", label: "Internet", group: "Casa", icon: Wifi },
  { id: "lightbulb", label: "Utilidades", group: "Casa", icon: Lightbulb },
  { id: "key-round", label: "Aluguel", group: "Casa", icon: KeyRound },
  { id: "wrench", label: "Manutenção", group: "Casa", icon: Wrench },
  { id: "hammer", label: "Reforma", group: "Casa", icon: Hammer },

  // Alimentacao
  { id: "utensils", label: "Restaurante", group: "Alimentação", icon: Utensils },
  { id: "coffee", label: "Café", group: "Alimentação", icon: Coffee },
  { id: "shopping-cart", label: "Supermercado", group: "Alimentação", icon: ShoppingCart },
  { id: "shopping-bag", label: "Mercado", group: "Alimentação", icon: ShoppingBag },
  { id: "wine", label: "Bebidas", group: "Alimentação", icon: Wine },
  { id: "cake", label: "Confeitaria", group: "Alimentação", icon: Cake },
  { id: "leaf", label: "Orgânicos", group: "Alimentação", icon: Leaf },

  // Mobilidade & Viagem
  { id: "car", label: "Carro", group: "Mobilidade", icon: Car },
  { id: "fuel", label: "Combustível", group: "Mobilidade", icon: Fuel },
  { id: "bus", label: "Ônibus", group: "Mobilidade", icon: Bus },
  { id: "train", label: "Metrô", group: "Mobilidade", icon: Train },
  { id: "bike", label: "Bicicleta", group: "Mobilidade", icon: Bike },
  { id: "plane", label: "Viagem", group: "Mobilidade", icon: Plane },
  { id: "map-pin", label: "Passeios", group: "Mobilidade", icon: MapPin },

  // Saude & Cuidado
  { id: "heart-pulse", label: "Saúde", group: "Saúde & Cuidado", icon: HeartPulse },
  { id: "stethoscope", label: "Consultas", group: "Saúde & Cuidado", icon: Stethoscope },
  { id: "pill", label: "Farmácia", group: "Saúde & Cuidado", icon: Pill },
  { id: "dumbbell", label: "Academia", group: "Saúde & Cuidado", icon: Dumbbell },
  { id: "scissors", label: "Cuidados", group: "Saúde & Cuidado", icon: Scissors },
  { id: "heart", label: "Bem-estar", group: "Saúde & Cuidado", icon: Heart },
  { id: "baby", label: "Família", group: "Saúde & Cuidado", icon: Baby },
  { id: "paw-print", label: "Pets", group: "Saúde & Cuidado", icon: PawPrint },
  { id: "dog", label: "Cachorro", group: "Saúde & Cuidado", icon: Dog },

  // Lazer & Cultura
  { id: "book-open", label: "Livros", group: "Lazer & Cultura", icon: BookOpen },
  { id: "music", label: "Música", group: "Lazer & Cultura", icon: Music },
  { id: "headphones", label: "Streaming", group: "Lazer & Cultura", icon: Headphones },
  { id: "clapperboard", label: "Cinema", group: "Lazer & Cultura", icon: Clapperboard },
  { id: "tv", label: "TV", group: "Lazer & Cultura", icon: Tv },
  { id: "gamepad-2", label: "Jogos", group: "Lazer & Cultura", icon: Gamepad2 },
  { id: "ticket", label: "Eventos", group: "Lazer & Cultura", icon: Ticket },
  { id: "camera", label: "Fotografia", group: "Lazer & Cultura", icon: Camera },
  { id: "palette", label: "Arte", group: "Lazer & Cultura", icon: Palette },
  { id: "sun", label: "Férias", group: "Lazer & Cultura", icon: Sun },
  { id: "flower-2", label: "Jardim", group: "Lazer & Cultura", icon: Flower2 },

  // Compras & Estilo
  { id: "shirt", label: "Vestuário", group: "Compras & Estilo", icon: Shirt },
  { id: "gift", label: "Presentes", group: "Compras & Estilo", icon: Gift },
  { id: "sparkles", label: "Especiais", group: "Compras & Estilo", icon: Sparkles },
  { id: "smartphone", label: "Celular", group: "Compras & Estilo", icon: Smartphone },
  { id: "laptop", label: "Tecnologia", group: "Compras & Estilo", icon: Laptop },
  { id: "phone", label: "Telefonia", group: "Compras & Estilo", icon: Phone },
  { id: "tag", label: "Outros", group: "Compras & Estilo", icon: Tag },

  // Trabalho & Financas
  { id: "briefcase", label: "Trabalho", group: "Trabalho & Finanças", icon: Briefcase },
  { id: "graduation-cap", label: "Educação", group: "Trabalho & Finanças", icon: GraduationCap },
  { id: "repeat", label: "Assinaturas", group: "Trabalho & Finanças", icon: Repeat },
  { id: "receipt", label: "Contas", group: "Trabalho & Finanças", icon: Receipt },
  { id: "wallet", label: "Carteira", group: "Trabalho & Finanças", icon: Wallet },
  { id: "credit-card", label: "Cartão", group: "Trabalho & Finanças", icon: CreditCard },
  { id: "landmark", label: "Banco", group: "Trabalho & Finanças", icon: Landmark },
  { id: "piggy-bank", label: "Reserva", group: "Trabalho & Finanças", icon: PiggyBank },
  { id: "trending-up", label: "Investimentos", group: "Trabalho & Finanças", icon: TrendingUp },
  { id: "coins", label: "Rendimentos", group: "Trabalho & Finanças", icon: Coins },
  { id: "banknote", label: "Salário", group: "Trabalho & Finanças", icon: Banknote },
  { id: "shield", label: "Seguros", group: "Trabalho & Finanças", icon: Shield },
  { id: "umbrella", label: "Proteção", group: "Trabalho & Finanças", icon: Umbrella },
  { id: "award", label: "Bônus", group: "Trabalho & Finanças", icon: Award },
];

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = Object.fromEntries(
  CATEGORY_ICON_OPTIONS.map((item) => [item.id, item.icon])
);

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName) return Tag;
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}

export const CATEGORY_COZY_COLORS: { name: string; hex: string }[] = [
  { name: "Verde Sálvia", hex: "#4E6E58" },
  { name: "Musgo Suave", hex: "#6C7D68" },
  { name: "Oliva Clara", hex: "#8B8E67" },
  { name: "Areia Dourada", hex: "#C49A6C" },
  { name: "Caramelo", hex: "#A87B51" },
  { name: "Café Suave", hex: "#8C6D53" },
  { name: "Pêssego Terroso", hex: "#CE8D73" },
  { name: "Terracota", hex: "#B85D43" },
  { name: "Bordô Suave", hex: "#8D494E" },
  { name: "Rosa Antigo", hex: "#B07C82" },
  { name: "Lavanda Seca", hex: "#7E6F88" },
  { name: "Ameixa Editorial", hex: "#5E5066" },
  { name: "Azul Ardósia", hex: "#586E82" },
  { name: "Petróleo Suave", hex: "#4D7375" },
  { name: "Cinza Taupe", hex: "#7A746C" },
  { name: "Grafite Quente", hex: "#4B4742" },
];
